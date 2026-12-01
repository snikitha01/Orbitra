"""
SQLite Database Persistence for ORBITRA.
Uses Python standard library sqlite3 for reliable persistence across restarts
without Cython/compiled extension issues.

Tables:
- space_objects: Cataloged satellites and debris with TLEs, source, and retrieval timestamps.
- conjunction_events: Screened close-approach detections.
- maneuver_simulations: Saved avoidance maneuver simulations for Mission Replay and Reporting.
- system_events: Mission Control recent event feed.
"""

import os
import json
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

DB_DIR = os.path.join(os.path.dirname(__file__), "..", "data")
DB_PATH = os.path.join(DB_DIR, "orbitra.db")


def get_connection() -> sqlite3.Connection:
    os.makedirs(DB_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS space_objects (
                norad_id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                intl_designator TEXT,
                category TEXT NOT NULL,
                status TEXT NOT NULL,
                line1 TEXT NOT NULL,
                line2 TEXT NOT NULL,
                source TEXT NOT NULL,
                tle_epoch TEXT,
                retrieved_at TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS maneuver_simulations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                sat_norad_id INTEGER NOT NULL,
                sat_name TEXT NOT NULL,
                deb_norad_id INTEGER NOT NULL,
                deb_name TEXT NOT NULL,
                tca_original TEXT NOT NULL,
                original_miss_km REAL NOT NULL,
                new_miss_km REAL NOT NULL,
                delta_v_total_m_s REAL NOT NULL,
                maneuver_type TEXT NOT NULL,
                lead_time_hours REAL NOT NULL,
                target_clearance_km REAL NOT NULL,
                payload_json TEXT NOT NULL
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS system_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp TEXT NOT NULL,
                event_type TEXT NOT NULL,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                details TEXT NOT NULL,
                is_demo INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


def log_system_event(
    event_type: str,
    severity: str,
    title: str,
    details: str,
    is_demo: bool = False,
) -> None:
    init_db()
    conn = get_connection()
    try:
        conn.execute(
            """
            INSERT INTO system_events (timestamp, event_type, severity, title, details, is_demo)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                datetime.now(timezone.utc).isoformat(),
                event_type,
                severity,
                title,
                details,
                1 if is_demo else 0,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def get_recent_events(limit: int = 25) -> List[Dict[str, Any]]:
    init_db()
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM system_events ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
        return [
            {
                "id": r["id"],
                "timestamp": r["timestamp"],
                "event_type": r["event_type"],
                "severity": r["severity"],
                "title": r["title"],
                "details": r["details"],
                "is_demo": bool(r["is_demo"]),
            }
            for r in rows
        ]
    finally:
        conn.close()


def save_maneuver_simulation(record: Dict[str, Any]) -> int:
    init_db()
    conn = get_connection()
    try:
        cur = conn.execute(
            """
            INSERT INTO maneuver_simulations (
                created_at, sat_norad_id, sat_name, deb_norad_id, deb_name,
                tca_original, original_miss_km, new_miss_km, delta_v_total_m_s,
                maneuver_type, lead_time_hours, target_clearance_km, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                datetime.now(timezone.utc).isoformat(),
                record["sat_norad_id"],
                record["sat_name"],
                record["deb_norad_id"],
                record["deb_name"],
                record["tca_original"],
                record["original_miss_km"],
                record["new_miss_km"],
                record["delta_v_total_m_s"],
                record["maneuver_type"],
                record["lead_time_hours"],
                record["target_clearance_km"],
                json.dumps(record["payload"]),
            ),
        )
        conn.commit()
        return int(cur.lastrowid)
    finally:
        conn.close()


def list_maneuver_simulations(limit: int = 20) -> List[Dict[str, Any]]:
    init_db()
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT * FROM maneuver_simulations ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
        results = []
        for r in rows:
            results.append(
                {
                    "id": r["id"],
                    "created_at": r["created_at"],
                    "sat_norad_id": r["sat_norad_id"],
                    "sat_name": r["sat_name"],
                    "deb_norad_id": r["deb_norad_id"],
                    "deb_name": r["deb_name"],
                    "tca_original": r["tca_original"],
                    "original_miss_km": r["original_miss_km"],
                    "new_miss_km": r["new_miss_km"],
                    "delta_v_total_m_s": r["delta_v_total_m_s"],
                    "maneuver_type": r["maneuver_type"],
                    "lead_time_hours": r["lead_time_hours"],
                    "target_clearance_km": r["target_clearance_km"],
                    "payload": json.loads(r["payload_json"]),
                }
            )
        return results
    finally:
        conn.close()


def upsert_space_objects(objects: List[Dict[str, Any]]) -> None:
    init_db()
    conn = get_connection()
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        for obj in objects:
            conn.execute(
                """
                INSERT INTO space_objects (
                    norad_id, name, intl_designator, category, status,
                    line1, line2, source, tle_epoch, retrieved_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(norad_id) DO UPDATE SET
                    name=excluded.name,
                    intl_designator=excluded.intl_designator,
                    category=excluded.category,
                    status=excluded.status,
                    line1=excluded.line1,
                    line2=excluded.line2,
                    source=excluded.source,
                    tle_epoch=excluded.tle_epoch,
                    retrieved_at=excluded.retrieved_at
                """,
                (
                    obj["norad_id"],
                    obj["name"],
                    obj.get("intl_designator", ""),
                    obj["category"],
                    obj["status"],
                    obj["line1"],
                    obj["line2"],
                    obj["source"],
                    obj.get("tle_epoch", ""),
                    obj.get("retrieved_at", now_iso),
                ),
            )
        conn.commit()
    finally:
        conn.close()
