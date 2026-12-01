"""
FastAPI Routes for Satellite & Debris Intelligence, Propagation, Time Scrubber, and Orbit Tracks.
"""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query

from app.database.db import get_recent_events
from app.services.astrodynamics import EARTH_RADIUS_EQUATORIAL_KM
from app.services.coordinate_transform import ecef_to_geodetic, teme_to_ecef
from app.services.data_ingestion import ingestion_service
from app.services.orbital_propagation import (
    calculate_keplerian_elements,
    parse_tle_to_satrec,
    propagate_sgp4,
)
from app.utils.vec3 import v_norm, v_sub

router = APIRouter()


def enrich_object_state(obj: Dict[str, Any], target_dt: datetime) -> Dict[str, Any]:
    """Calculate instantaneous position, velocity, and Keplerian orbital parameters at target_dt."""
    sat = parse_tle_to_satrec(obj["line1"], obj["line2"])
    r, v, err = propagate_sgp4(sat, target_dt)

    if err != 0:
        return {**obj, "error": f"SGP4 error {err}"}

    alt = v_norm(r) - EARTH_RADIUS_EQUATORIAL_KM
    speed = v_norm(v)

    r_ecef, _ = teme_to_ecef(r, v, target_dt)
    lat, lon, _ = ecef_to_geodetic(r_ecef)
    kep = calculate_keplerian_elements(r, v)

    regime = (
        "HEO"
        if kep["eccentricity"] >= 0.25
        else ("LEO" if alt < 2000.0 else ("MEO" if alt < 35000.0 else "GEO"))
    )

    return {
        **obj,
        "regime": regime,
        "propagated_at_utc": target_dt.isoformat(),
        "altitude_km": round(alt, 2),
        "velocity_km_s": round(speed, 3),
        "position_teme": [round(float(x), 2) for x in r],
        "velocity_teme": [round(float(x), 3) for x in v],
        "latitude_deg": round(lat, 4),
        "longitude_deg": round(lon, 4),
        "orbital_elements": kep,
    }


@router.get("/objects", response_model=List[Dict[str, Any]])
def list_objects(
    category: Optional[str] = None,
    search: Optional[str] = None,
    offset_hours: float = 0.0,
    min_alt_km: Optional[float] = None,
    max_alt_km: Optional[float] = None,
    min_inc_deg: Optional[float] = None,
    max_inc_deg: Optional[float] = None,
    limit: int = 120,
):
    """Retrieve cataloged orbital objects propagated to UTC + offset_hours."""
    objs = ingestion_service.get_all_objects()
    target_dt = datetime.now(timezone.utc) + timedelta(hours=offset_hours)

    enriched_list: List[Dict[str, Any]] = []
    for o in objs:
        if category and category.upper() != "ALL":
            if category.upper() == "DEBRIS" and o.get("category") != "DEBRIS":
                continue
            if category.upper() == "SATELLITE" and o.get("category") == "DEBRIS":
                continue
            if category.upper() == "DEFUNCT" and o.get("status") != "DEFUNCT":
                continue
        if search:
            s = search.lower()
            if s not in o["name"].lower() and str(o["norad_id"]) not in s:
                continue

        state = enrich_object_state(o, target_dt)
        alt = state.get("altitude_km")
        inc = (state.get("orbital_elements") or {}).get("inclination_deg")

        if min_alt_km is not None and alt is not None and alt < min_alt_km:
            continue
        if max_alt_km is not None and alt is not None and alt > max_alt_km:
            continue
        if min_inc_deg is not None and inc is not None and inc < min_inc_deg:
            continue
        if max_inc_deg is not None and inc is not None and inc > max_inc_deg:
            continue

        enriched_list.append(state)
        if len(enriched_list) >= limit:
            break

    return enriched_list


@router.get("/objects/{norad_id}")
def get_object_details(norad_id: int, offset_hours: float = 0.0):
    """Retrieve comprehensive orbital state and details for a specific object."""
    obj = ingestion_service.get_object_by_id(norad_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Object not found in catalog")
    target_dt = datetime.now(timezone.utc) + timedelta(hours=offset_hours)
    return enrich_object_state(obj, target_dt)


@router.get("/objects/{norad_id}/orbit_path")
def get_orbit_path(norad_id: int, points: int = 90, offset_hours: float = 0.0):
    """Generate discretized orbital trajectory points over one full orbital period."""
    obj = ingestion_service.get_object_by_id(norad_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Object not found")

    start_dt = datetime.now(timezone.utc) + timedelta(hours=offset_hours)
    sat = parse_tle_to_satrec(obj["line1"], obj["line2"])

    r0, v0, _ = propagate_sgp4(sat, start_dt)
    elements = calculate_keplerian_elements(r0, v0)
    period_min = elements.get("period_minutes", 95.0)
    if period_min <= 0 or period_min > 1500.0:
        period_min = 95.0

    duration_sec = period_min * 60.0
    dt_step = duration_sec / max(30, points)

    path_points = []
    for i in range(points + 1):
        t_sec = i * dt_step
        step_dt = start_dt + timedelta(seconds=t_sec)
        r, v, err = propagate_sgp4(sat, step_dt)
        if err == 0:
            path_points.append(
                {
                    "t_offset_sec": round(t_sec, 1),
                    "r": [round(float(x), 2) for x in r],
                    "v": [round(float(x), 3) for x in v],
                }
            )

    return {
        "norad_id": norad_id,
        "name": obj["name"],
        "period_minutes": period_min,
        "num_points": len(path_points),
        "trajectory": path_points,
    }


@router.get("/compare")
def compare_objects(id_a: int = Query(...), id_b: int = Query(...), offset_hours: float = 0.0):
    """Compare two satellites/debris side-by-side including instantaneous separation."""
    obj_a = ingestion_service.get_object_by_id(id_a)
    obj_b = ingestion_service.get_object_by_id(id_b)
    if not obj_a or not obj_b:
        raise HTTPException(status_code=404, detail="One or both objects not found")
    target_dt = datetime.now(timezone.utc) + timedelta(hours=offset_hours)
    sa = enrich_object_state(obj_a, target_dt)
    sb = enrich_object_state(obj_b, target_dt)
    sep_km = None
    if sa.get("position_teme") and sb.get("position_teme"):
        sep_km = round(v_norm(v_sub(sa["position_teme"], sb["position_teme"])), 3)
    return {
        "object_a": sa,
        "object_b": sb,
        "instantaneous_separation_km": sep_km,
        "evaluated_at_utc": target_dt.isoformat(),
    }


@router.post("/refresh")
def refresh_catalog(group: str = "stations"):
    """Manually fetch latest TLEs from CelesTrak without masking failures."""
    res = ingestion_service.fetch_celestrak(group)
    return {
        "status": "success" if res["success"] else "error",
        "error": res.get("error"),
        "fetched_count": res.get("fetched_count", 0),
        "total_catalog_count": len(res["objects"]),
        "source": ingestion_service.data_source_mode,
        "last_refresh": ingestion_service.last_refresh,
    }


@router.post("/reset_sample")
def reset_to_sample():
    """Restore bundled sample demonstration dataset."""
    objs = ingestion_service.reset_to_bundled_sample()
    return {
        "status": "success",
        "count": len(objs),
        "source": ingestion_service.data_source_mode,
        "last_refresh": ingestion_service.last_refresh,
    }


@router.get("/status")
def system_data_status():
    """Get catalog data freshness and source statistics."""
    return ingestion_service.get_status()


@router.get("/events")
def system_events(limit: int = 20):
    """Retrieve Mission Control recent orbital/telemetry events."""
    return get_recent_events(limit=limit)
