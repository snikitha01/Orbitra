"""
Two-Line Element (TLE) Parsing, Checksum Validation, and Epoch Extraction.
"""

from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional, Tuple


def compute_tle_checksum(line: str) -> int:
    """Compute modulo-10 TLE checksum for columns 1..68."""
    total = 0
    for ch in line[:68]:
        if ch.isdigit():
            total += int(ch)
        elif ch == "-":
            total += 1
    return total % 10


def validate_tle_lines(line1: str, line2: str, strict_checksum: bool = False) -> Tuple[bool, Optional[str]]:
    """Validate TLE structure, line numbers, catalog match, and optional checksum."""
    l1 = line1.rstrip()
    l2 = line2.rstrip()
    if len(l1) < 69 or len(l2) < 69:
        return False, "TLE line length shorter than 69 characters"
    if not l1.startswith("1 ") or not l2.startswith("2 "):
        return False, "TLE lines must start with '1 ' and '2 '"
    if l1[2:7].strip() != l2[2:7].strip():
        return False, "Catalog NORAD ID mismatch between Line 1 and Line 2"

    if strict_checksum:
        try:
            c1 = int(l1[68])
            c2 = int(l2[68])
            if compute_tle_checksum(l1) != c1 or compute_tle_checksum(l2) != c2:
                return False, "TLE checksum verification failed"
        except ValueError:
            return False, "Non-numeric TLE checksum character"

    return True, None


def parse_tle_epoch(line1: str) -> Optional[datetime]:
    """
    Extract TLE epoch (YYDDD.DDDDDDDD) as a UTC datetime.
    Year >= 57 -> 19xx, Year < 57 -> 20xx (NORAD convention).
    """
    try:
        epoch_str = line1[18:32].strip()
        yy = int(epoch_str[:2])
        year = 1900 + yy if yy >= 57 else 2000 + yy
        day_of_year = float(epoch_str[2:])
        jan1 = datetime(year, 1, 1, tzinfo=timezone.utc)
        return jan1 + timedelta(days=day_of_year - 1.0)
    except Exception:
        return None


def parse_tle_metadata(name: str, line1: str, line2: str) -> Dict[str, Any]:
    """Parse structural orbital metadata directly from a TLE record."""
    ok, err = validate_tle_lines(line1, line2, strict_checksum=False)
    if not ok:
        raise ValueError(f"Malformed TLE for '{name}': {err}")

    norad_id = int(line1[2:7].strip())
    intl_designator = line1[9:17].strip()
    epoch_dt = parse_tle_epoch(line1)
    inclination_deg = float(line2[8:16].strip())
    raan_deg = float(line2[17:25].strip())
    eccentricity = float("0." + line2[26:33].strip())
    arg_perigee_deg = float(line2[34:42].strip())
    mean_anomaly_deg = float(line2[43:51].strip())
    mean_motion_rev_day = float(line2[52:63].strip())

    return {
        "norad_id": norad_id,
        "name": name.strip(),
        "intl_designator": intl_designator,
        "tle_epoch": epoch_dt.isoformat() if epoch_dt else None,
        "inclination_deg": inclination_deg,
        "raan_deg": raan_deg,
        "eccentricity": eccentricity,
        "arg_perigee_deg": arg_perigee_deg,
        "mean_anomaly_deg": mean_anomaly_deg,
        "mean_motion_rev_day": mean_motion_rev_day,
    }
