"""
FastAPI Routes for Conjunction Screening, Collision Prediction, and Threat Monitoring.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query

from app.database.db import log_system_event
from app.schemas.schemas import ConjunctionScreeningRequest
from app.services.conjunction_screening import (
    check_altitude_band_overlap,
    calculate_conjunction_geometry,
)
from app.services.data_ingestion import ingestion_service

router = APIRouter()

# Monitored satellite/debris candidate pairs (NORAD IDs match TLE lines in DEFAULT_BUNDLE_DATA)
DEFAULT_MONITORED_PAIRS = [
    (25544, 43013),  # ISS vs SL-4 R/B DEB
    (40697, 39227),  # SENTINEL-2A vs FENGYUN 1C DEB-B (tight Sun-Synchronous encounter!)
    (28654, 36585),  # NOAA 18 vs CZ-4B DEB
    (20580, 31113),  # HST vs FENGYUN 1C DEB
    (48274, 33591),  # TIANGONG vs COSMOS 2251 DEB
    (44713, 34454),  # STARLINK-1007 vs IRIDIUM 33 DEB
]


@router.get("/active_alerts", response_model=List[Dict[str, Any]])
def get_active_conjunction_alerts(
    critical_km: float = Query(default=1.0, gt=0.0),
    high_km: float = Query(default=5.0, gt=0.0),
    moderate_km: float = Query(default=25.0, gt=0.0),
    assumed_sigma_km: Optional[float] = Query(default=None, gt=0.0),
):
    """Screen primary monitored satellite and debris pairs with configurable thresholds."""
    now_utc = datetime.now(timezone.utc)
    alerts = []
    thresholds = {
        "critical_km": critical_km,
        "high_km": high_km,
        "moderate_km": moderate_km,
    }

    for sat_id, deb_id in DEFAULT_MONITORED_PAIRS:
        sat_obj = ingestion_service.get_object_by_id(sat_id)
        deb_obj = ingestion_service.get_object_by_id(deb_id)
        if not sat_obj or not deb_obj:
            continue

        sat_tle = (sat_obj["line1"], sat_obj["line2"])
        deb_tle = (deb_obj["line1"], deb_obj["line2"])
        if not check_altitude_band_overlap(sat_tle, deb_tle, now_utc, margin_km=250.0):
            continue

        res = calculate_conjunction_geometry(
            sat_tle,
            deb_tle,
            now_utc,
            window_hours=36.0,
            coarse_step_sec=60.0,
            max_screening_km=500.0,
            thresholds_km=thresholds,
            assumed_sigma_km=assumed_sigma_km,
        )
        if res:
            alerts.append(
                {
                    "satellite_name": sat_obj["name"],
                    "satellite_id": sat_id,
                    "debris_name": deb_obj["name"],
                    "debris_id": deb_id,
                    "source_mode": sat_obj.get("source", "BUNDLED_SAMPLE"),
                    **res,
                }
            )

    alerts.sort(key=lambda x: x["miss_distance_km"])
    return alerts


@router.post("/screen", response_model=Dict[str, Any])
def screen_conjunction(req: ConjunctionScreeningRequest):
    """Run an on-demand conjunction screening between any two cataloged objects."""
    sat_obj = ingestion_service.get_object_by_id(req.sat_norad_id)
    deb_obj = ingestion_service.get_object_by_id(req.deb_norad_id)

    if not sat_obj:
        raise HTTPException(status_code=404, detail=f"Object NORAD {req.sat_norad_id} not found")
    if not deb_obj:
        raise HTTPException(status_code=404, detail=f"Object NORAD {req.deb_norad_id} not found")
    if req.sat_norad_id == req.deb_norad_id:
        raise HTTPException(status_code=400, detail="Select two distinct orbital objects")

    now_utc = datetime.now(timezone.utc)
    sat_tle = (sat_obj["line1"], sat_obj["line2"])
    deb_tle = (deb_obj["line1"], deb_obj["line2"])

    thresholds = {
        "critical_km": req.critical_km,
        "high_km": req.high_km,
        "moderate_km": req.moderate_km,
    }

    res = calculate_conjunction_geometry(
        sat_tle,
        deb_tle,
        now_utc,
        window_hours=req.window_hours,
        coarse_step_sec=req.coarse_step_sec,
        max_screening_km=req.max_screening_km,
        thresholds_km=thresholds,
        assumed_sigma_km=req.assumed_sigma_km,
        include_timeline=req.include_timeline,
    )

    if not res:
        return {
            "status": "CLEAR",
            "message": f"No close approach detected within {req.max_screening_km} km across {req.window_hours}h window",
            "satellite_name": sat_obj["name"],
            "satellite_id": req.sat_norad_id,
            "debris_name": deb_obj["name"],
            "debris_id": req.deb_norad_id,
            "window_hours": req.window_hours,
        }

    log_system_event(
        "CONJUNCTION_SCREEN",
        res["risk_level"],
        f"Screened {sat_obj['name']} vs {deb_obj['name']}",
        f"TCA {res['tca'][:19]} UTC | Miss {res['miss_distance_km']} km | Rel-V {res['relative_speed_km_s']} km/s",
        is_demo=(sat_obj.get("source") == "BUNDLED_SAMPLE"),
    )

    return {
        "status": "CONJUNCTION_DETECTED",
        "satellite_name": sat_obj["name"],
        "satellite_id": req.sat_norad_id,
        "debris_name": deb_obj["name"],
        "debris_id": req.deb_norad_id,
        "source_mode": sat_obj.get("source", "BUNDLED_SAMPLE"),
        **res,
    }
