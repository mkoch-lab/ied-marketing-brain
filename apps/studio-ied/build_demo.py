#!/usr/bin/env python3
"""Genera la demo statica pubblica di Mémoire de l’IED in /docs per GitHub Pages."""

from __future__ import annotations

import copy
import json
import re
import shutil
from pathlib import Path

from init_state import STATE_PATH, ensure_state
from server import WIKI_DIR, list_concepts

APP_DIR = Path(__file__).resolve().parent
WEB_DIR = APP_DIR / "web"
BRAIN_DIR = APP_DIR.parent.parent
DOCS_DIR = BRAIN_DIR / "docs"

STATIC_FILES = [
    "styles.css",
    "app.js",
    "icon.svg",
    "apple-touch-icon.png",
    "icon-192.png",
    "icon-512.png",
]


def extract_preview(rel_path: str, max_chars: int = 700) -> str:
    if not rel_path:
        return ""
    target = (WIKI_DIR / rel_path.lstrip("/")).resolve()
    if not target.is_relative_to(WIKI_DIR) or not target.is_file():
        return ""
    raw = target.read_text(encoding="utf-8")
    body = raw
    if raw.startswith("---"):
        parts = raw.split("---", 2)
        if len(parts) >= 3:
            body = parts[2].lstrip()
    clean_lines: list[str] = []
    for ln in body.splitlines():
        s = ln.strip()
        if s.startswith("![") or not s:
            continue
        clean_lines.append(re.sub(r"^#+\s*", "", s))
    full_text = "\n".join(clean_lines).strip()
    if len(full_text) <= max_chars:
        return full_text
    chunk = full_text[:max_chars]
    split_at = max(chunk.rfind("\n"), chunk.rfind(" "))
    if split_at > max_chars // 2:
        chunk = chunk[:split_at]
    return chunk.rstrip(" ,;:-(") + "…"


def build_demo() -> Path:
    ensure_state()
    state = copy.deepcopy(json.loads(STATE_PATH.read_text(encoding="utf-8")))

    # Sanitizza dati privati/personali
    state["quick_notes"] = []
    state["notifications"] = []
    cfg = state.get("config") or {}
    for secret_key in (
        "ied_ical_url",
        "moodle_user",
        "moodle_courses",
        "moodle_items_count",
        "moodle_connected",
        "last_moodle_sync",
    ):
        cfg.pop(secret_key, None)
    state["config"] = cfg

    # Aggiunge brevi anteprime sicure alle lezioni
    for lesson in state.get("lessons", []):
        dp = lesson.get("doc_path") or ""
        if dp:
            prev = extract_preview(dp, max_chars=700)
            if prev:
                lesson["demo_preview"] = prev

    # Aggiunge i concetti ripuliti
    concepts = list_concepts()
    state["concepts"] = concepts

    # Ricostruisce /docs da zero in modo pulito
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    (DOCS_DIR / ".nojekyll").write_text("", encoding="utf-8")

    for name in STATIC_FILES:
        src = WEB_DIR / name
        if src.is_file():
            shutil.copy2(src, DOCS_DIR / name)

    # Manifest relativo per GitHub Pages (/ied-marketing-brain/)
    manifest = json.loads((WEB_DIR / "manifest.json").read_text(encoding="utf-8"))
    manifest["start_url"] = "./"
    manifest["scope"] = "./"
    for ico in manifest.get("icons", []):
        if isinstance(ico.get("src"), str) and ico["src"].startswith("/"):
            ico["src"] = "." + ico["src"]
    (DOCS_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    # index.html relativo + flag MEMOIRE_DEMO_MODE
    html = (WEB_DIR / "index.html").read_text(encoding="utf-8")
    for asset in ('manifest.json', 'icon.svg', 'apple-touch-icon.png', 'styles.css', 'app.js'):
        html = html.replace(f'/{asset}', f'./{asset}')
    html = html.replace('Pronta · 0 token', 'Sempre attiva · Salvata su iPhone')
    html = re.sub(
        r'(<script\s+src="\./app\.js[^"]*"></script>)',
        r'<script>window.MEMOIRE_DEMO_MODE = true;</script>\n  \1',
        html,
    )
    (DOCS_DIR / "index.html").write_text(html, encoding="utf-8")

    # Service worker relativo per uso offline 24/7 su iPhone anche senza segnale
    sw_code = """const CACHE_NAME = "memoire-ied-pages-v2.20";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=2.20",
  "./app.js?v=2.20",
  "./manifest.json",
  "./demo-state.json",
  "./icon.svg",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
];

function fetchWithFastTimeout(request, ms = 2000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), ms);
  return fetch(request, { signal: ctrl.signal }).finally(() => clearTimeout(tid));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetchWithFastTimeout(event.request, 2000)
      .then((resp) => {
        if (resp && resp.status === 200) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const cached = await caches.match(event.request, { ignoreSearch: true });
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          return caches.match("./index.html", { ignoreSearch: true });
        }
        return Response.error();
      })
  );
});
"""
    (DOCS_DIR / "sw.js").write_text(sw_code, encoding="utf-8")

    (DOCS_DIR / "demo-state.json").write_text(
        json.dumps(state, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return DOCS_DIR


if __name__ == "__main__":
    out = build_demo()
    print(f"Demo generata in: {out}")
