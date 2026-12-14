#!/usr/bin/env python3
"""Server locale leggero (0 token LLM) per Mémoire de l’IED (iPhone 16 + Mac)."""

from __future__ import annotations

import argparse
import json
import os
import re
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo

from init_state import STATE_PATH, ensure_state

APP_DIR = Path(__file__).resolve().parent
WEB_DIR = APP_DIR / "web"
BRAIN_DIR = APP_DIR.parent.parent
WIKI_DIR = (BRAIN_DIR / "wiki").resolve()
CONCEPTS_DIR = WIKI_DIR / "concepts"
QUICK_NOTES_MD = WIKI_DIR / "queries" / "note-al-volo.md"

MOODLE_BASE = "https://learn.ied.it"
MOODLE_SECRET_PATH = APP_DIR / "data" / ".moodle_secret.json"
MOODLE_SNAPSHOT_PATH = APP_DIR / "data" / "moodle_snapshot.json"
NTFY_TOPIC_PATH = APP_DIR / "data" / ".ntfy_topic"
AUTO_SYNC_INTERVAL_SEC = 900

STATE_LOCK = threading.Lock()
MOODLE_LOCK = threading.Lock()
ROME_TZ = ZoneInfo("Europe/Rome")

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
}


def get_lan_ip() -> str:
    """Restituisce l'IP locale Wi-Fi del Mac senza fare traffico di rete."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("10.255.255.255", 1))
        ip = sock.getsockname()[0]
    except OSError:
        ip = "127.0.0.1"
    finally:
        sock.close()
    return ip


def get_bonjour_host() -> str:
    """Restituisce il nome mDNS .local del Mac per funzionare anche su hotspot iPhone."""
    try:
        out = subprocess.check_output(["scutil", "--get", "LocalHostName"], text=True, timeout=2).strip()
        if out:
            return f"{out.lower()}.local"
    except Exception:
        pass
    host = socket.gethostname().split(".")[0].strip() or "localhost"
    return f"{host.lower()}.local"


def _strip_md(line: str) -> str:
    """Rimuove formattazione Markdown grezza per ottenere testo pulito e leggibile."""
    cleaned = re.sub(r"^\s*[-*•]\s+", "", line.strip())
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", cleaned)
    cleaned = cleaned.replace("**", "").replace("__", "").replace("`", "").replace("*", "")
    return re.sub(r"\s+", " ", cleaned).strip()


def _clean_concept_summary(body: str, max_chars: int = 360) -> str:
    """Estrae una sintesi leggibile senza mai troncare le parole a metà."""
    clean_lines: list[str] = []
    for ln in body.splitlines():
        raw = ln.strip()
        if not raw or raw.startswith("#") or raw.startswith("!") or raw == "---":
            continue
        stripped = _strip_md(raw)
        if stripped:
            clean_lines.append(stripped)

    if not clean_lines:
        return ""

    first = clean_lines[0]
    text = f"{first} {clean_lines[1]}" if first.endswith(":") and len(clean_lines) > 1 else first
    if len(text) <= max_chars:
        return text

    window = text[:max_chars]
    best_period = window.rfind(". ")
    best_semi = window.rfind("; ")
    if best_period >= 100 and best_period >= best_semi:
        return window[: best_period + 1].strip()
    if best_semi >= 100:
        return window[:best_semi].strip() + "."

    last_space = window.rfind(" ")
    trimmed = window[:last_space] if last_space > 0 else window
    trimmed = trimmed.rstrip(" ,;:-(")
    return trimmed + "…"


def parse_concept_metadata(path: Path) -> dict:
    """Estrae titolo, materia e anteprima di una nota concetto in wiki/concepts/."""
    text = path.read_text(encoding="utf-8")
    subject = "generale"
    title = path.stem.replace("-", " ").title()
    body = text

    if text.startswith("---"):
        parts = text.split("---", 2)
        if len(parts) >= 3:
            fm, body = parts[1], parts[2]
            if "materia/marketing" in fm or "marketing-culturale" in fm:
                subject = "marketing"
            elif "materia/diritto" in fm or "diritto-informazione" in fm:
                subject = "diritto"
            elif "materia/metodologia" in fm or "metodologia-progettuale" in fm:
                subject = "metodologia"
            elif "materia/comunicazione-sociale" in fm or "storia-comunicazione-sociale" in fm:
                subject = "comunicazione"
            m_title = re.search(r'^title:\s*"?(.+?)"?\s*$', fm, re.M)
            if m_title:
                title = m_title.group(1).strip()

    m_h1 = re.search(r"^#\s+(.+)$", body, re.M)
    if m_h1:
        title = m_h1.group(1).strip()

    summary = _clean_concept_summary(body)
    return {
        "id": f"con-{path.stem}",
        "slug": path.stem,
        "title": title,
        "subject": subject,
        "doc_path": f"concepts/{path.name}",
        "summary": summary,
    }


def list_concepts() -> list[dict]:
    if not CONCEPTS_DIR.is_dir():
        return []
    return [parse_concept_metadata(p) for p in sorted(CONCEPTS_DIR.glob("*.md"))]


def load_state() -> dict:
    ensure_state()
    with STATE_LOCK:
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))


def save_state(new_state: dict) -> dict:
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with STATE_LOCK:
        tmp = STATE_PATH.with_suffix(".tmp")
        tmp.write_text(json.dumps(new_state, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, STATE_PATH)
    return new_state


def append_quick_note_to_wiki(note: dict, subjects: dict) -> None:
    QUICK_NOTES_MD.parent.mkdir(parents=True, exist_ok=True)
    if not QUICK_NOTES_MD.is_file():
        QUICK_NOTES_MD.write_text(
            "---\n"
            "type: query\n"
            f"created: {datetime.now().strftime('%Y-%m-%d')}\n"
            f"updated: {datetime.now().strftime('%Y-%m-%d')}\n"
            "tags: [note-al-volo, memoire-de-lied]\n"
            "---\n\n"
            "# Note al volo (Mémoire de l’IED)\n\n",
            encoding="utf-8",
        )
    subj_label = subjects.get(note.get("subject", "generale"), {}).get("label", "Generale")
    line = f"- **[{note['created_at']}] ({subj_label}):** {note['text']}\n"
    with QUICK_NOTES_MD.open("a", encoding="utf-8") as fh:
        fh.write(line)


def read_safe_wiki_doc(rel_path: str) -> tuple[int, dict]:
    clean = rel_path.strip().lstrip("/")
    if not clean or not clean.endswith(".md"):
        return HTTPStatus.BAD_REQUEST, {"error": "Percorso documento non valido"}
    target = (WIKI_DIR / clean).resolve()
    if not target.is_relative_to(WIKI_DIR):
        return HTTPStatus.FORBIDDEN, {"error": "Accesso negato fuori dalla cartella wiki"}
    if not target.is_file():
        return HTTPStatus.NOT_FOUND, {"error": "Documento non trovato"}

    raw = target.read_text(encoding="utf-8")
    body = raw
    title = target.stem.replace("-", " ").title()
    if raw.startswith("---"):
        parts = raw.split("---", 2)
        if len(parts) >= 3:
            body = parts[2].lstrip()

    m_h1 = re.search(r"^#\s+(.+)$", body, re.M)
    if m_h1:
        title = m_h1.group(1).strip()

    rendered_lines: list[str] = []
    for ln in body.splitlines():
        if ln.strip().startswith("!["):
            alt = re.findall(r"!\[([^\]]*)\]", ln)
            label = alt[0] if alt else "Slide"
            rendered_lines.append(f"[{label} su Mac]")
        else:
            rendered_lines.append(ln)
    clean_body = "\n".join(rendered_lines)
    truncated = False
    if len(clean_body) > 95000:
        clean_body = clean_body[:95000] + "\n\n[... Testo lungo troncato per lettura veloce mobile; versione integrale su Mac ...]"
        truncated = True

    return HTTPStatus.OK, {
        "path": clean,
        "title": title,
        "content": clean_body,
        "truncated": truncated,
    }


def _unescape_ics(val: str) -> str:
    return val.replace("\\n", "\n").replace("\\,", ",").replace("\\;", ";").strip()


def _parse_ics_dt(raw: str) -> tuple[str, str, bool]:
    """Ritorna (YYYY-MM-DD, HH:MM, is_all_day) in fuso Europe/Rome."""
    v = raw.strip()
    if len(v) == 8 and v.isdigit():
        return f"{v[:4]}-{v[4:6]}-{v[6:8]}", "", True
    m = re.match(r"^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$", v)
    if not m:
        return "", "", False
    y, mo, d, hh, mm, ss, z = m.groups()
    dt = datetime(int(y), int(mo), int(d), int(hh), int(mm), int(ss))
    if z == "Z":
        dt = dt.replace(tzinfo=timezone.utc).astimezone(ROME_TZ)
    return dt.strftime("%Y-%m-%d"), dt.strftime("%H:%M"), False


def _infer_subject(summary: str) -> str:
    s = summary.lower()
    if "marketing" in s:
        return "marketing"
    if "diritto" in s:
        return "diritto"
    if "metodologia" in s:
        return "metodologia"
    if "comunicazione" in s:
        return "comunicazione"
    return "generale"


def _clean_room(raw_loc: str, summary: str) -> str:
    loc = raw_loc.strip()
    if not loc:
        return "Online" if "online" in summary.lower() else "IED"
    # Es. "B1.5 - Roma Branca 122 - Branca - 122 - Roma" -> "B1.5"
    if " - " in loc:
        return loc.split(" - ", 1)[0].strip()
    return loc


def parse_ics_events(ics_text: str) -> list[dict]:
    unfolded = re.sub(r"\r?\n[ \t]", "", ics_text)
    events: list[dict] = []
    for block in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", unfolded, flags=re.S):
        props: dict[str, str] = {}
        for line in block.splitlines():
            if ":" not in line:
                continue
            key_part, val = line.split(":", 1)
            key = key_part.split(";", 1)[0].strip().upper()
            props[key] = _unescape_ics(val)
        summary = props.get("SUMMARY", "")
        if not summary:
            continue
        lower_sum = summary.lower()
        raw_loc = props.get("LOCATION", "")
        desc = props.get("DESCRIPTION", "")
        # Ignora festività / indisponibilità di sistema
        if (
            "indisponibilit" in lower_sum
            or "vacanze" in lower_sum
            or lower_sum in ("epifania", "immacolata", "pasqua", "lunedì dell'angelo")
        ) and not raw_loc and not desc:
            continue
        d_str, start_t, all_day = _parse_ics_dt(props.get("DTSTART", ""))
        _, end_t, _ = _parse_ics_dt(props.get("DTEND", ""))
        if not d_str or all_day:
            continue
        room = _clean_room(raw_loc, summary)
        lecturer = ""
        if desc:
            m_doc = re.search(r"Docent[ei]\s*:\s*(.+)", desc, flags=re.I)
            raw_doc = m_doc.group(1).strip().splitlines()[0] if m_doc else desc.strip().splitlines()[0]
            lecturer = raw_doc.title() if raw_doc.isupper() else raw_doc
        cancelled = "annullat" in lower_sum or props.get("STATUS", "").upper() == "CANCELLED"
        events.append({
            "uid": props.get("UID", ""),
            "date": d_str,
            "start_time": start_t,
            "end_time": end_t,
            "subject": _infer_subject(summary),
            "title": re.sub(r"^\[ANNULLATO\]\s*", "", summary, flags=re.I).strip(),
            "room": room,
            "lecturer": lecturer,
            "cancelled": cancelled,
            "notes": "",
        })
    return events


def sync_calendar_from_ical() -> dict:
    state = load_state()
    cfg = state.get("config", {})
    ical_url = str(cfg.get("ied_ical_url") or "").strip()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
    if not ical_url:
        return {"ok": False, "error": "URL iCal (.ics) non configurato", "changes": [], "synced_at": now_str, "state": state}

    req = urllib.request.Request(ical_url, headers={"User-Agent": "MemoireIED/2.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        ics_raw = resp.read().decode("utf-8", errors="replace")

    parsed = parse_ics_events(ics_raw)
    if not parsed:
        return {"ok": False, "error": "Nessuna lezione trovata nel feed iCal", "changes": [], "synced_at": now_str, "state": state}

    today_str = datetime.now().strftime("%Y-%m-%d")
    min_feed_date = min(ev["date"] for ev in parsed)
    old_list = state.get("calendar", [])
    old_by_uid = {c.get("uid"): c for c in old_list if c.get("uid")}
    old_by_sig = {(c.get("date"), c.get("start_time"), c.get("subject")): c for c in old_list}

    # Preserva le lezioni storiche precedenti alla finestra del link iCal
    merged: list[dict] = [c for c in old_list if (c.get("date") or "") < min_feed_date]

    changes: list[str] = []
    for idx, ev in enumerate(sorted(parsed, key=lambda x: (x["date"], x["start_time"])), 1):
        prev = (old_by_uid.get(ev["uid"]) if ev.get("uid") else None) or old_by_sig.get((ev["date"], ev["start_time"], ev["subject"]))
        if prev:
            att = prev.get("attendance", "presente" if ev["date"] <= today_str else "da_svolgere")
            diffs = []
            if prev.get("room") != ev["room"]:
                diffs.append(f"aula {prev.get('room')} -> {ev['room']}")
            if prev.get("start_time") != ev["start_time"] or prev.get("end_time") != ev["end_time"]:
                diffs.append(f"orario {prev.get('start_time')}-{prev.get('end_time')} -> {ev['start_time']}-{ev['end_time']}")
            if bool(prev.get("cancelled")) != bool(ev["cancelled"]):
                diffs.append("ANNULLATA" if ev["cancelled"] else "ripristinata")
            if diffs:
                changes.append(f"Calendario {ev['date']} ({ev['title']}): " + ", ".join(diffs))
            item_id = prev.get("id") or f"cal-ics-{idx}"
        else:
            att = "presente" if ev["date"] <= today_str else "da_svolgere"
            if ev["date"] >= today_str:
                changes.append(f"Nuova voce calendario {ev['date']} {ev['start_time']}-{ev['end_time']}: {ev['title']} ({ev['room']})")
            item_id = f"cal-ics-{idx}"

        merged.append({
            "id": item_id,
            "uid": ev.get("uid", ""),
            "date": ev["date"],
            "start_time": ev["start_time"],
            "end_time": ev["end_time"],
            "subject": ev["subject"],
            "title": ev["title"],
            "room": ev["room"],
            "lecturer": ev["lecturer"],
            "cancelled": ev["cancelled"],
            "attendance": att,
            "notes": ev["notes"],
        })

    merged.sort(key=lambda x: (x.get("date", ""), x.get("start_time", "")))
    state["calendar"] = merged
    cfg["last_calendar_sync"] = now_str
    state["config"] = cfg
    for ch in changes:
        state.setdefault("notifications", []).insert(0, {
            "id": f"not-{int(datetime.now().timestamp() * 1000)}-{len(state.get('notifications', []))}",
            "date": now_str,
            "source": "ied",
            "text": ch,
            "seen": False,
        })
    save_state(state)
    if changes:
        notify_macos("Mémoire de l’IED · Orario", changes[0])
        notify_iphone_push("Memoire IED: Orario", "\n".join(changes[:3]))
    state["concepts"] = list_concepts()
    return {"ok": True, "changes": changes, "count": len(merged), "synced_at": now_str, "state": state}


def load_ntfy_topic() -> str:
    if not NTFY_TOPIC_PATH.is_file():
        return ""
    try:
        return NTFY_TOPIC_PATH.read_text(encoding="utf-8").strip()
    except Exception:
        return ""


def notify_iphone_push(title: str, body: str, click_url: str = "https://mkoch-lab.github.io/ied-marketing-brain/") -> bool:
    """Invia una notifica push su iPhone via ntfy.sh (solo 0 token)."""
    topic = load_ntfy_topic()
    if not topic:
        return False
    ascii_title = title.encode("ascii", "ignore").decode("ascii").strip() or "Memoire IED"
    try:
        req = urllib.request.Request(
            f"https://ntfy.sh/{urllib.parse.quote(topic)}",
            data=body.encode("utf-8"),
            headers={
                "Title": ascii_title,
                "Priority": "high",
                "Click": click_url,
                "Content-Type": "text/plain; charset=utf-8",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            return 200 <= getattr(resp, "status", 200) < 300
    except Exception:
        return False


def notify_macos(title: str, body: str) -> None:
    """Invia una notifica macOS silenziosa solo in caso di novità reali."""
    try:
        clean_t = str(title).replace('"', "'").replace("\n", " ")[:80]
        clean_b = str(body).replace('"', "'").replace("\n", " ")[:180]
        subprocess.run(
            ["osascript", "-e", f'display notification "{clean_b}" with title "{clean_t}"'],
            check=False,
            capture_output=True,
            timeout=3,
        )
    except Exception:
        pass


def load_moodle_secret() -> dict | None:
    if not MOODLE_SECRET_PATH.is_file():
        return None
    try:
        data = json.loads(MOODLE_SECRET_PATH.read_text(encoding="utf-8"))
        if isinstance(data, dict) and data.get("token"):
            return data
    except Exception:
        return None
    return None


def save_moodle_secret(secret: dict) -> None:
    MOODLE_SECRET_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = MOODLE_SECRET_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(secret, ensure_ascii=False, indent=2), encoding="utf-8")
    os.chmod(tmp, 0o600)
    os.replace(tmp, MOODLE_SECRET_PATH)
    try:
        os.chmod(MOODLE_SECRET_PATH, 0o600)
    except OSError:
        pass


def clear_moodle_secret() -> None:
    for p in (MOODLE_SECRET_PATH, MOODLE_SNAPSHOT_PATH):
        try:
            if p.is_file():
                p.unlink()
        except OSError:
            pass


def _moodle_call(token: str, wsfunction: str, params: dict | None = None) -> dict | list:
    query: dict[str, str] = {
        "wstoken": token,
        "wsfunction": wsfunction,
        "moodlewsrestformat": "json",
    }
    if params:
        for k, v in params.items():
            query[str(k)] = str(v)
    encoded = urllib.parse.urlencode(query).encode("utf-8")
    req = urllib.request.Request(
        f"{MOODLE_BASE}/webservice/rest/server.php",
        data=encoded,
        headers={"Content-Type": "application/x-www-form-urlencoded", "User-Agent": "MemoireIED/2.8"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="replace"))
    if isinstance(data, dict) and (data.get("exception") or data.get("errorcode")):
        raise ValueError(data.get("message") or data.get("errorcode") or "Errore Moodle Web Service")
    return data


def _moodle_exchange_token(username: str, password: str) -> str:
    payload = urllib.parse.urlencode({
        "username": username,
        "password": password,
        "service": "moodle_mobile_app",
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{MOODLE_BASE}/login/token.php",
        data=payload,
        headers={"Content-Type": "application/x-www-form-urlencoded", "User-Agent": "MemoireIED/2.8"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="replace"))
    if isinstance(data, dict) and data.get("token"):
        return str(data["token"]).strip()
    err = (data or {}).get("error") or (data or {}).get("errorcode") or "Credenziali IED non valide o accesso SSO richiesto"
    raise ValueError(str(err))


def fetch_moodle_snapshot(token: str) -> dict:
    info = _moodle_call(token, "core_webservice_get_site_info")
    if not isinstance(info, dict) or not info.get("userid"):
        raise ValueError("Impossibile leggere il profilo utente Moodle")
    userid = info["userid"]
    fullname = str(info.get("fullname") or info.get("username") or "Studente IED").strip()

    courses_raw = _moodle_call(token, "core_enrol_get_users_courses", {"userid": userid})
    if not isinstance(courses_raw, list):
        courses_raw = []

    items: dict[str, dict] = {}
    courses_summary: list[dict] = []
    for c in courses_raw:
        cid = c.get("id")
        cname = str(c.get("fullname") or c.get("shortname") or f"Corso {cid}").strip()
        course_count = 0
        try:
            sections = _moodle_call(token, "core_course_get_contents", {"courseid": cid})
        except Exception:
            sections = []
        if not isinstance(sections, list):
            sections = []
        for sec in sections:
            sec_name = str(sec.get("name") or "").strip()
            for mod in sec.get("modules") or []:
                mid = mod.get("id")
                mname = str(mod.get("name") or "").strip()
                modname = str(mod.get("modname") or "").strip()
                murl = str(mod.get("url") or "").strip()
                contents = mod.get("contents") or []
                if contents:
                    for f in contents:
                        fname = str(f.get("filename") or mname or "file").strip()
                        key = f"{cid}:{mid}:{fname}"
                        items[key] = {
                            "course": cname,
                            "section": sec_name,
                            "label": f"{mname} ({fname})" if mname and fname != mname else fname,
                            "modname": modname,
                            "url": str(f.get("fileurl") or murl or "").strip(),
                        }
                        course_count += 1
                elif mname:
                    key = f"{cid}:{mid}:{mname}"
                    items[key] = {
                        "course": cname,
                        "section": sec_name,
                        "label": mname,
                        "modname": modname,
                        "url": murl,
                    }
                    course_count += 1
        courses_summary.append({"id": cid, "name": cname, "count": course_count})

    return {
        "userid": userid,
        "fullname": fullname,
        "courses": courses_summary,
        "items": items,
        "fetched_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
    }


def sync_moodle(is_initial: bool = False) -> dict:
    with MOODLE_LOCK:
        secret = load_moodle_secret()
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
        state = load_state()
        if not secret:
            state["concepts"] = list_concepts()
            return {"ok": False, "connected": False, "error": "Moodle non ancora collegato", "new_items": [], "synced_at": now_str, "state": state}

        token = str(secret.get("token") or "").strip()
        new_snap = fetch_moodle_snapshot(token)

        old_items: dict = {}
        if MOODLE_SNAPSHOT_PATH.is_file():
            try:
                old_snap = json.loads(MOODLE_SNAPSHOT_PATH.read_text(encoding="utf-8"))
                old_items = old_snap.get("items") or {}
            except Exception:
                old_items = {}

        new_items_txt: list[str] = []
        if not is_initial and old_items:
            for k, item in new_snap["items"].items():
                if k not in old_items:
                    new_items_txt.append(f"Moodle · {item['course']}: nuovo contenuto «{item['label']}»")

        MOODLE_SNAPSHOT_PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp = MOODLE_SNAPSHOT_PATH.with_suffix(".tmp")
        tmp.write_text(json.dumps(new_snap, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, MOODLE_SNAPSHOT_PATH)

        cfg = state.setdefault("config", {})
        cfg["last_moodle_sync"] = now_str
        cfg["moodle_connected"] = True
        cfg["moodle_user"] = new_snap["fullname"]
        cfg["moodle_courses"] = new_snap["courses"]
        cfg["moodle_items_count"] = len(new_snap["items"])
        for msg in new_items_txt:
            state.setdefault("notifications", []).insert(0, {
                "id": f"not-mdl-{int(datetime.now().timestamp() * 1000)}-{len(state.get('notifications', []))}",
                "date": now_str,
                "source": "moodle",
                "text": msg,
                "seen": False,
            })
        save_state(state)
        if new_items_txt:
            notify_macos("Mémoire de l’IED · Moodle", new_items_txt[0])
            notify_iphone_push("Memoire IED: Moodle", "\n".join(new_items_txt[:3]))
        state["concepts"] = list_concepts()
        return {
            "ok": True,
            "connected": True,
            "fullname": new_snap["fullname"],
            "courses": new_snap["courses"],
            "items_count": len(new_snap["items"]),
            "new_items": new_items_txt,
            "synced_at": now_str,
            "state": state,
        }


def start_background_sync_loop() -> None:
    """Controlla automaticamente Cineca (e Moodle se collegato) ogni 30 minuti senza token LLM."""
    def _runner() -> None:
        while True:
            time.sleep(AUTO_SYNC_INTERVAL_SEC)
            try:
                sync_calendar_from_ical()
            except Exception:
                pass
            try:
                if load_moodle_secret():
                    sync_moodle(is_initial=False)
            except Exception:
                pass

    t = threading.Thread(target=_runner, name="memoire-auto-sync", daemon=True)
    t.start()


class StudioHandler(BaseHTTPRequestHandler):
    server_version = "MemoireIED/2.0"

    def log_message(self, format: str, *args) -> None:
        return

    def send_json(self, status: int, payload: dict) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def read_json_body(self) -> dict | None:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length == 0:
            return {}
        if length < 0 or length > 2_000_000:
            return None
        raw = self.rfile.read(length).decode("utf-8")
        return json.loads(raw)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/state":
            state = load_state()
            state["concepts"] = list_concepts()
            self.send_json(HTTPStatus.OK, state)
            return

        if path == "/api/network-info":
            port = self.server.server_address[1]
            ip = get_lan_ip()
            state = load_state()
            cfg = state.get("config", {})
            self.send_json(
                HTTPStatus.OK,
                {
                    "lan_ip": ip,
                    "port": port,
                    "mac_url": f"http://localhost:{port}",
                    "iphone_url": f"http://{ip}:{port}",
                    "bonjour_url": f"http://{get_bonjour_host()}:{port}",
                    "last_calendar_sync": cfg.get("last_calendar_sync", ""),
                    "last_moodle_sync": cfg.get("last_moodle_sync", ""),
                    "has_ical": bool(cfg.get("ied_ical_url")),
                    "calendar_connected": bool(cfg.get("ied_ical_url")),
                    "calendar_count": len(state.get("calendar", [])),
                    "moodle_connected": bool(load_moodle_secret()),
                    "moodle_user": cfg.get("moodle_user", ""),
                    "moodle_courses": cfg.get("moodle_courses", []),
                    "moodle_items_count": cfg.get("moodle_items_count", 0),
                    "auto_check_minutes": AUTO_SYNC_INTERVAL_SEC // 60,
                },
            )
            return

        if path == "/api/doc":
            qs = urllib.parse.parse_qs(parsed.query)
            rel = (qs.get("path") or [""])[0]
            status, payload = read_safe_wiki_doc(rel)
            self.send_json(status, payload)
            return

        rel_file = "index.html" if path in ("", "/") else path.lstrip("/")
        content_type = "application/manifest+json; charset=utf-8" if rel_file == "manifest.json" else None

        target = (WEB_DIR / rel_file).resolve()
        if not target.is_relative_to(WEB_DIR.resolve()) or not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "Risorsa non trovata")
            return

        data = target.read_bytes()
        mime = content_type or MIME_TYPES.get(target.suffix.lower(), "application/octet-stream")
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache" if target.suffix in (".html", ".js", ".css", ".json") else "public, max-age=3600")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/state":
            try:
                body = self.read_json_body()
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "JSON non valido"})
                return
            if not isinstance(body, dict):
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Corpo mancante"})
                return
            clean_state = {k: v for k, v in body.items() if k != "concepts"}
            saved = save_state(clean_state)
            saved["concepts"] = list_concepts()
            self.send_json(HTTPStatus.OK, saved)
            return

        if path == "/api/sync-calendar":
            try:
                result = sync_calendar_from_ical()
                self.send_json(HTTPStatus.OK if result.get("ok") else HTTPStatus.BAD_REQUEST, result)
            except Exception as exc:
                self.send_json(HTTPStatus.BAD_GATEWAY, {"ok": False, "error": f"Errore sync Cineca: {exc}"})
            return

        if path == "/api/moodle/connect":
            try:
                body = self.read_json_body() or {}
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "JSON non valido"})
                return
            token = str(body.get("token") or "").strip()
            username = str(body.get("username") or "").strip()
            password = str(body.get("password") or "")
            try:
                if not token:
                    if not username or not password:
                        self.send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "error": "Inserisci email/username e password IED, oppure la chiave Moodle"})
                        return
                    token = _moodle_exchange_token(username, password)
                save_moodle_secret({"token": token, "connected_at": datetime.now().strftime("%Y-%m-%d %H:%M")})
                result = sync_moodle(is_initial=True)
                self.send_json(HTTPStatus.OK, result)
            except ValueError as exc:
                clear_moodle_secret()
                self.send_json(HTTPStatus.UNAUTHORIZED, {"ok": False, "error": str(exc)})
            except Exception as exc:
                clear_moodle_secret()
                self.send_json(HTTPStatus.BAD_GATEWAY, {"ok": False, "error": f"Errore connessione Moodle: {exc}"})
            return

        if path == "/api/moodle/sync":
            try:
                result = sync_moodle(is_initial=False)
                self.send_json(HTTPStatus.OK if result.get("ok") else HTTPStatus.BAD_REQUEST, result)
            except ValueError as exc:
                self.send_json(HTTPStatus.UNAUTHORIZED, {"ok": False, "error": str(exc)})
            except Exception as exc:
                self.send_json(HTTPStatus.BAD_GATEWAY, {"ok": False, "error": f"Errore controllo Moodle: {exc}"})
            return

        if path == "/api/moodle/disconnect":
            clear_moodle_secret()
            state = load_state()
            cfg = state.setdefault("config", {})
            cfg["moodle_connected"] = False
            cfg["moodle_user"] = ""
            cfg["moodle_courses"] = []
            cfg["moodle_items_count"] = 0
            cfg["last_moodle_sync"] = ""
            save_state(state)
            state["concepts"] = list_concepts()
            self.send_json(HTTPStatus.OK, {"ok": True, "state": state})
            return

        if path == "/api/push/test":
            ok = notify_iphone_push("Memoire IED: Test", "Notifiche push attive sul tuo iPhone!")
            self.send_json(HTTPStatus.OK, {"ok": ok})
            return

        if path == "/api/quick-note":
            try:
                body = self.read_json_body()
            except Exception:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "JSON non valido"})
                return
            text = str((body or {}).get("text", "")).strip()
            subject = str((body or {}).get("subject", "generale")).strip() or "generale"
            if not text:
                self.send_json(HTTPStatus.BAD_REQUEST, {"error": "Testo nota vuoto"})
                return
            state = load_state()
            note = {
                "id": f"qn-{int(datetime.now().timestamp() * 1000)}",
                "created_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
                "subject": subject,
                "text": text,
            }
            state.setdefault("quick_notes", []).insert(0, note)
            save_state(state)
            append_quick_note_to_wiki(note, state.get("subjects", {}))
            state["concepts"] = list_concepts()
            self.send_json(HTTPStatus.OK, {"note": note, "state": state})
            return

        self.send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint non trovato"})


def main() -> int:
    parser = argparse.ArgumentParser(description="Avvia il server locale di Mémoire de l’IED.")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()

    ensure_state()
    start_background_sync_loop()
    httpd = ThreadingHTTPServer((args.host, args.port), StudioHandler)
    lan_ip = get_lan_ip()
    print(f"Mémoire de l’IED attivo -> Mac: http://localhost:{args.port} | iPhone 16: http://{lan_ip}:{args.port}", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
