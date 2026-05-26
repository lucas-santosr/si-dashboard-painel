"""
main.py — FastAPI: serve o dashboard e a API de dados.
"""

import os
import logging
import asyncio
import time
import webbrowser
from datetime import datetime
from contextlib import asynccontextmanager
from logging.handlers import RotatingFileHandler
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from config import config
from db import fetch_sis, get_cache_status

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)

os.makedirs("logs", exist_ok=True)
_fh = RotatingFileHandler(
    "logs/si-dashboard.log",
    maxBytes=5 * 1024 * 1024,
    backupCount=3,
    encoding="utf-8",
)
_fh.setFormatter(logging.Formatter(
    "%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
))
logging.getLogger().addHandler(_fh)

logger = logging.getLogger("si_dashboard")

_BROWSER_LOCK = Path(".run/browser.lock")
_BROWSER_DEBOUNCE_SEC = 30


def _open_browser_once() -> None:
    if not config.OPEN_BROWSER:
        return
    _BROWSER_LOCK.parent.mkdir(exist_ok=True)
    now = time.time()
    if _BROWSER_LOCK.exists():
        try:
            if now - float(_BROWSER_LOCK.read_text()) < _BROWSER_DEBOUNCE_SEC:
                return
        except ValueError:
            pass
    _BROWSER_LOCK.write_text(str(now))
    webbrowser.open(config.app_url)
    logger.info(f"Navegador aberto em {config.app_url}")


async def _auto_refresh():
    """Atualiza o cache automaticamente a cada CACHE_TTL segundos."""
    while True:
        await asyncio.sleep(config.CACHE_TTL)
        try:
            result = await asyncio.to_thread(fetch_sis, True)
            logger.info(f"Auto-refresh: {result['count']} SIs")
        except Exception as e:
            logger.error(f"Falha no auto-refresh: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Iniciando SI Dashboard...")
    try:
        result = await asyncio.to_thread(fetch_sis, True)
        logger.info(f"Pronto — {result['count']} SIs carregadas.")
    except Exception as e:
        logger.warning(f"Não foi possível carregar dados na inicialização: {e}")
    await asyncio.sleep(0.5)
    await asyncio.to_thread(_open_browser_once)
    task = asyncio.create_task(_auto_refresh())
    yield
    task.cancel()


app = FastAPI(title="SI Dashboard", lifespan=lifespan, docs_url=None, redoc_url=None)

app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/", include_in_schema=False)
def index():
    return FileResponse("static/index.html")


@app.get("/api/sis")
async def get_sis(force: bool = False):
    try:
        return await asyncio.to_thread(fetch_sis, force)
    except Exception:
        raise HTTPException(status_code=503, detail="Banco indisponível.")


@app.get("/api/health")
def health():
    cache = get_cache_status()
    status = "ok" if cache["count"] > 0 else "degraded"
    return {
        "status": status,
        "timestamp": datetime.now().isoformat(),
        "cache": cache,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=config.APP_PORT,
        reload=True,
    )
