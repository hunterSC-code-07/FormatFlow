import hashlib
import json
import secrets
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Any


def _hash_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


class EnterpriseStore:
    """SQLite-backed store for API keys, team members, corporate presets, and SSO config."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS api_keys (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    key_prefix TEXT NOT NULL,
                    key_hash TEXT NOT NULL UNIQUE,
                    scopes TEXT NOT NULL,
                    rate_limit_rpm INTEGER NOT NULL,
                    request_count INTEGER NOT NULL DEFAULT 0,
                    revoked INTEGER NOT NULL DEFAULT 0,
                    created_at REAL NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS team_members (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE,
                    role TEXT NOT NULL,
                    status TEXT NOT NULL,
                    created_at REAL NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS kv_settings (
                    key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL
                )
                """
            )

            # Seed default presets & SSO config if absent
            if not self._get_kv(conn, "corporate_presets"):
                self._set_kv(
                    conn,
                    "corporate_presets",
                    {
                        "watermark_text": "CONFIDENTIAL",
                        "watermark_color": "#3b82f6",
                        "watermark_opacity": 0.25,
                        "standard_resize_width": 1600,
                        "page_number_format": "page-of-total",
                        "page_number_position": "bottom-center",
                        "processing_region": "local-only",
                    },
                )
            if not self._get_kv(conn, "sso_config"):
                self._set_kv(
                    conn,
                    "sso_config",
                    {
                        "enabled": False,
                        "provider_name": "Okta / Azure AD / Google OIDC",
                        "issuer_url": "",
                        "client_id": "",
                        "allowed_domain": "",
                        "enforce_sso": False,
                    },
                )

            existing_members = conn.execute("SELECT COUNT(*) FROM team_members").fetchone()[0]
            if existing_members == 0:
                conn.execute(
                    """
                    INSERT INTO team_members (id, name, email, role, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    ("mem_owner", "Workspace Owner", "admin@formatflow.local", "owner", "active", time.time()),
                )

    def _get_kv(self, conn: sqlite3.Connection, key: str) -> dict[str, Any] | None:
        row = conn.execute("SELECT value_json FROM kv_settings WHERE key = ?", (key,)).fetchone()
        return json.loads(row["value_json"]) if row else None

    def _set_kv(self, conn: sqlite3.Connection, key: str, value: dict[str, Any]) -> None:
        conn.execute(
            """
            INSERT INTO kv_settings (key, value_json) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json
            """,
            (key, json.dumps(value)),
        )

    # ---- API Keys ----
    def create_api_key(self, name: str, scopes: list[str], rate_limit_rpm: int) -> dict[str, Any]:
        key_id = f"key_{uuid.uuid4().hex[:10]}"
        raw_secret = f"ff_live_{secrets.token_urlsafe(24)}"
        prefix = raw_secret[:14] + "..."
        now = time.time()

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes, rate_limit_rpm, request_count, revoked, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)
                """,
                (key_id, name, prefix, _hash_key(raw_secret), json.dumps(scopes), rate_limit_rpm, now),
            )

        return {
            "id": key_id,
            "name": name,
            "key_prefix": prefix,
            "api_key": raw_secret,
            "scopes": scopes,
            "rate_limit_rpm": rate_limit_rpm,
            "request_count": 0,
            "revoked": False,
            "created_at": now,
        }

    def list_api_keys(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, name, key_prefix, scopes, rate_limit_rpm, request_count, revoked, created_at FROM api_keys ORDER BY created_at DESC"
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "name": r["name"],
                    "key_prefix": r["key_prefix"],
                    "scopes": json.loads(r["scopes"]),
                    "rate_limit_rpm": r["rate_limit_rpm"],
                    "request_count": r["request_count"],
                    "revoked": bool(r["revoked"]),
                    "created_at": r["created_at"],
                }
                for r in rows
            ]

    def verify_api_key(self, raw_key: str) -> dict[str, Any] | None:
        if not raw_key:
            return None
        hashed = _hash_key(raw_key.strip())
        with self._connect() as conn:
            row = conn.execute(
                "SELECT id, name, key_prefix, scopes, rate_limit_rpm, request_count, revoked FROM api_keys WHERE key_hash = ?",
                (hashed,),
            ).fetchone()
            if not row or row["revoked"]:
                return None
            return {
                "id": row["id"],
                "name": row["name"],
                "key_prefix": row["key_prefix"],
                "scopes": json.loads(row["scopes"]),
                "rate_limit_rpm": row["rate_limit_rpm"],
                "request_count": row["request_count"],
            }

    def increment_key_usage(self, key_id: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "UPDATE api_keys SET request_count = request_count + 1 WHERE id = ?",
                (key_id,),
            )

    def revoke_api_key(self, key_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("UPDATE api_keys SET revoked = 1 WHERE id = ?", (key_id,))
            return cur.rowcount > 0

    # ---- Team ----
    def list_team(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, name, email, role, status, created_at FROM team_members ORDER BY created_at ASC"
            ).fetchall()
            return [dict(r) for r in rows]

    def add_team_member(self, name: str, email: str, role: str) -> dict[str, Any]:
        member_id = f"mem_{uuid.uuid4().hex[:8]}"
        now = time.time()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO team_members (id, name, email, role, status, created_at)
                VALUES (?, ?, ?, ?, 'invited', ?)
                """,
                (member_id, name.strip(), email.strip().lower(), role, now),
            )
        return {
            "id": member_id,
            "name": name.strip(),
            "email": email.strip().lower(),
            "role": role,
            "status": "invited",
            "created_at": now,
        }

    def update_team_role(self, member_id: str, role: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("UPDATE team_members SET role = ? WHERE id = ?", (role, member_id))
            return cur.rowcount > 0

    def remove_team_member(self, member_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM team_members WHERE id = ?", (member_id,))
            return cur.rowcount > 0

    # ---- Presets & SSO ----
    def get_presets(self) -> dict[str, Any]:
        with self._connect() as conn:
            return self._get_kv(conn, "corporate_presets") or {}

    def save_presets(self, presets: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            self._set_kv(conn, "corporate_presets", presets)
            return presets

    def get_sso(self) -> dict[str, Any]:
        with self._connect() as conn:
            return self._get_kv(conn, "sso_config") or {}

    def save_sso(self, sso: dict[str, Any]) -> dict[str, Any]:
        with self._connect() as conn:
            self._set_kv(conn, "sso_config", sso)
            return sso
