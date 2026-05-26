"""
config.py — Leitura centralizada das variáveis de ambiente.
"""

import os

from dotenv import load_dotenv

load_dotenv()


class Config:
    DB_HOST = os.getenv("DB_HOST", "localhost")
    DB_PORT = int(os.getenv("DB_PORT", "5432"))
    DB_NAME = os.getenv("DB_NAME")
    DB_USER = os.getenv("DB_USER")
    DB_PASSWORD = os.getenv("DB_PASSWORD")
    DB_OPTIONS = os.getenv("DB_OPTIONS", '-c search_path="EQM_BI_ENERGIMP"')
    CACHE_TTL = int(os.getenv("CACHE_TTL", "3600"))

    APP_HOST = os.getenv("APP_HOST", "127.0.0.1")
    APP_PORT = int(os.getenv("APP_PORT", "8000"))
    OPEN_BROWSER = os.getenv("OPEN_BROWSER", "true").lower() in ("1", "true", "yes")

    @property
    def app_url(self) -> str:
        return f"http://{self.APP_HOST}:{self.APP_PORT}"


config = Config()
