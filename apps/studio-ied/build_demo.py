#!/usr/bin/env python3
"""Genera la demo statica pubblica di Mémoire de l’IED in /docs per GitHub Pages."""

from __future__ import annotations

import base64
import copy
import hashlib
import hmac
import json
import re
import secrets
import shutil
import subprocess
from pathlib import Path

from init_state import STATE_PATH, ensure_state
from server import WIKI_DIR, list_concepts

APP_DIR = Path(__file__).resolve().parent
WEB_DIR = APP_DIR / "web"
BRAIN_DIR = APP_DIR.parent.parent
DOCS_DIR = BRAIN_DIR / "docs"
VAULT_PASS_PATH = APP_DIR / "data" / ".vault_pass"

STATIC_FILES = [
    "styles.css",
    "app.js",
    "icon.svg",
    "apple-touch-icon.png",
    "icon-192.png",
    "icon-512.png",
]


def encrypt_vault(payload_dict: dict, password: str) -> dict:
    """Cifra il payload JSON con PBKDF2-SHA256 + AES-256-CBC + HMAC-SHA256."""
    salt = secrets.token_bytes(16)
    iv = secrets.token_bytes(16)
    iterations = 250_000
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations, dklen=64)
    enc_key, mac_key = dk[:32], dk[32:]
    plaintext = json.dumps(payload_dict, ensure_ascii=False).encode("utf-8")
    proc = subprocess.run(
        ["/usr/bin/openssl", "enc", "-aes-256-cbc", "-K", enc_key.hex(), "-iv", iv.hex(), "-nosalt"],
        input=plaintext,
        capture_output=True,
        check=True,
    )
    ct = proc.stdout
    mac = hmac.new(mac_key, iv + ct, hashlib.sha256).digest()
    return {
        "v": 1,
        "alg": "PBKDF2-SHA256+AES-256-CBC+HMAC-SHA256",
        "iter": iterations,
        "salt": base64.b64encode(salt).decode("ascii"),
        "iv": base64.b64encode(iv).decode("ascii"),
        "ct": base64.b64encode(ct).decode("ascii"),
        "mac": base64.b64encode(mac).decode("ascii"),
    }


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

    # Mantiene gli ultimi 20 avvisi reali nel vault cifrato AES-256
    state["quick_notes"] = []
    state["notifications"] = (state.get("notifications") or [])[:20]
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

    # Nessun testo o anteprima delle sbobine esportato nel vault
    for lesson in state.get("lessons", []):
        lesson.pop("demo_preview", None)

    # Aggiunge i concetti ripuliti
    concepts = list_concepts()
    state["concepts"] = concepts

    # Ricostruisce /docs da zero in modo pulito
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    (DOCS_DIR / ".nojekyll").write_text("", encoding="utf-8")
    (DOCS_DIR / "robots.txt").write_text("User-agent: *\nDisallow: /\n", encoding="utf-8")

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
    html = html.replace(
        '<meta charset="utf-8" />',
        '<meta charset="utf-8" />\n  <meta name="robots" content="noindex, nofollow, noarchive" />',
    )
    html = html.replace('Pronta · 0 token', 'Accesso privato')
    html = re.sub(
        r'(<script\s+src="\./app\.js[^"]*"></script>)',
        r'<script>window.MEMOIRE_DEMO_MODE = true;</script>\n  \1',
        html,
    )
    (DOCS_DIR / "index.html").write_text(html, encoding="utf-8")

    m_ver = re.search(r"app\.js\?v=([0-9.]+)", html)
    if not m_ver:
        raise ValueError("Versione asset mancante in index.html")
    asset_ver = m_ver.group(1)

    # Service worker relativo per uso offline 24/7 su iPhone anche senza segnale
    sw_code = """const CACHE_NAME = "memoire-ied-pages-v__VER__";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=__VER__",
  "./app.js?v=__VER__",
  "./manifest.json",
  "./vault.enc.json",
  "./icon.svg",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
];

function fetchWithFastTimeout(request, ms = 2000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), ms);
  const target = request.mode === "navigate" ? request.url : request;
  return fetch(target, { signal: ctrl.signal, cache: "no-cache" }).finally(() => clearTimeout(tid));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          STATIC_ASSETS.map((url) =>
            fetch(url, { cache: "no-cache" }).then((resp) => {
              if (resp && resp.ok) return cache.put(url, resp);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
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
""".replace("__VER__", asset_ver)
    (DOCS_DIR / "sw.js").write_text(sw_code, encoding="utf-8")

    if not VAULT_PASS_PATH.is_file():
        raise FileNotFoundError(f"Manca il file password locale: {VAULT_PASS_PATH}")
    vault_pass = VAULT_PASS_PATH.read_text(encoding="utf-8").strip()
    if not vault_pass:
        raise ValueError("La password in .vault_pass è vuota")

    (DOCS_DIR / "demo-state.json").unlink(missing_ok=True)
    vault_obj = encrypt_vault(state, vault_pass)
    (DOCS_DIR / "vault.enc.json").write_text(
        json.dumps(vault_obj, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return DOCS_DIR


if __name__ == "__main__":
    out = build_demo()
    print(f"Demo generata in: {out}")
