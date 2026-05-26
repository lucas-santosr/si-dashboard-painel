"""Extrai logo base64 do index.html para static/assets/."""
import base64
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
html_path = ROOT / "static" / "index.html"
out_dir = ROOT / "static" / "assets"
out_path = out_dir / "logo-energimp.png"

html = html_path.read_text(encoding="utf-8")
match = re.search(r'src="data:image/png;base64,([^"]+)"', html)
if not match:
    raise SystemExit("Logo base64 não encontrado no index.html")

out_dir.mkdir(parents=True, exist_ok=True)
out_path.write_bytes(base64.b64decode(match.group(1)))
print(f"OK: {out_path} ({out_path.stat().st_size} bytes)")

new_html = re.sub(
    r'<img src="data:image/png;base64,[^"]+" alt="ENERGIMP" class="header-logo">',
    '<img src="/static/assets/logo-energimp.png" alt="ENERGIMP" class="header-logo">',
    html,
)
if new_html != html:
    html_path.write_text(new_html, encoding="utf-8")
    print("OK: index.html atualizado")
