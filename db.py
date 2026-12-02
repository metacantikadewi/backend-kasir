import os
from contextlib import contextmanager
import psycopg2
from psycopg2.extras import RealDictCursor
from dotenv import load_dotenv

load_dotenv()


def get_db_connection():
    database_url = (os.getenv("DATABASE_URL") or "").strip()
    ssl_enabled = (os.getenv("DB_SSL") or "true").strip().lower() in ("true", "1", "yes")
    sslmode = "require" if ssl_enabled else "disable"

    if database_url:
        return psycopg2.connect(database_url)

    host = (os.getenv("DB_HOST") or "").strip()
    port = int((os.getenv("DB_PORT") or "5432").strip())
    dbname = (os.getenv("DB_NAME") or "postgres").strip()
    user = (os.getenv("DB_USER") or "").strip()
    password = os.getenv("DB_PASSWORD") or ""

    if not host or not user:
        raise ValueError("Konfigurasi DATABASE_URL atau DB_HOST & DB_USER belum lengkap di .env")

    return psycopg2.connect(
        host=host,
        port=port,
        dbname=dbname,
        user=user,
        password=password,
        sslmode=sslmode,
    )


@contextmanager
def db_cursor(dict_cursor: bool = True):
    conn = get_db_connection()
    cursor_factory = RealDictCursor if dict_cursor else None
    cur = conn.cursor(cursor_factory=cursor_factory)
    try:
        yield conn, cur
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()
        conn.close()