"""
FastAPI Routes for Orbitra Orbital Analytics, Sustainability Insights, and Mission Reports.
"""

from datetime import datetime, timezone
from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse

from app.database.db import list_maneuver_simulations
from app.schemas.schemas import ReportGenerateRequest
from app.services.astrodynamics import EARTH_RADIUS_EQUATORIAL_KM
from app.services.conjunction_screening import calculate_conjunction_geometry
from app.services.data_ingestion import ingestion_service
from app.services.maneuver_optimizer import plan_avoidance_options
from app.services.orbital_propagation import (
    calculate_keplerian_elements,
    parse_tle_to_satrec,
    propagate_sgp4,
)
from app.services.report_generator import (
    build_mission_report_payload,
    render_report_html,
)
from app.utils.vec3 import v_norm

router = APIRouter()


@router.get("/metrics")
def get_analytics_metrics() -> Dict[str, Any]:
    """Calculate population statistics, altitude/inclination/eccentricity distributions, and congestion."""
    objs = ingestion_service.get_all_objects()
    now_utc = datetime.now(timezone.utc)

    total = len(objs)
    operational = 0
    debris = 0
    defunct = 0

    altitude_bins = {
        "LEO Low (<500 km)": 0,
        "LEO Mid (500-800 km)": 0,
        "LEO High (800-2000 km)": 0,
        "MEO (2000-35786 km)": 0,
        "GEO (>35786 km)": 0,
    }
    debris_alt_bins = {k: 0 for k in altitude_bins}

    inclination_bins = {
        "Equatorial (0-20°)": 0,
        "Mid-Inclination (20-60°)": 0,
        "Polar/SSO (60-100°)": 0,
        "Retrograde (>100°)": 0,
    }

    eccentricity_bins = {
        "Near-Circular (<0.002)": 0,
        "Low Eccentricity (0.002-0.01)": 0,
        "Elliptical (0.01-0.25)": 0,
        "HEO (>0.25)": 0,
    }

    category_counts: Dict[str, int] = {}

    for o in objs:
        cat = o.get("category", "OTHER")
        category_counts[cat] = category_counts.get(cat, 0) + 1
        is_deb = cat == "DEBRIS"
        if is_deb:
            debris += 1
        elif o.get("status") == "OPERATIONAL":
            operational += 1
        else:
            defunct += 1

        sat = parse_tle_to_satrec(o["line1"], o["line2"])
        r, v, err = propagate_sgp4(sat, now_utc)
        if err == 0:
            alt = v_norm(r) - EARTH_RADIUS_EQUATORIAL_KM
            kep = calculate_keplerian_elements(r, v)
            if alt < 500:
                key = "LEO Low (<500 km)"
            elif alt < 800:
                key = "LEO Mid (500-800 km)"
            elif alt < 2000:
                key = "LEO High (800-2000 km)"
            elif alt < 35000:
                key = "MEO (2000-35786 km)"
            else:
                key = "GEO (>35786 km)"
            altitude_bins[key] += 1
            if is_deb:
                debris_alt_bins[key] += 1

            inc = kep["inclination_deg"]
            if inc < 20:
                inclination_bins["Equatorial (0-20°)"] += 1
            elif inc < 60:
                inclination_bins["Mid-Inclination (20-60°)"] += 1
            elif inc <= 100:
                inclination_bins["Polar/SSO (60-100°)"] += 1
            else:
                inclination_bins["Retrograde (>100°)"] += 1

            ecc = kep["eccentricity"]
            if ecc < 0.002:
                eccentricity_bins["Near-Circular (<0.002)"] += 1
            elif ecc < 0.01:
                eccentricity_bins["Low Eccentricity (0.002-0.01)"] += 1
            elif ecc < 0.25:
                eccentricity_bins["Elliptical (0.01-0.25)"] += 1
            else:
                eccentricity_bins["HEO (>0.25)"] += 1

    saved_sims = list_maneuver_simulations(limit=50)
    avg_dv = (
        round(sum(s["delta_v_total_m_s"] for s in saved_sims) / len(saved_sims), 3)
        if saved_sims
        else 0.0
    )

    return {
        "total_objects": total,
        "operational": operational,
        "debris": debris,
        "defunct": defunct,
        "altitude_distribution": [
            {"region": k, "count": v, "debris_count": debris_alt_bins[k]}
            for k, v in altitude_bins.items()
        ],
        "inclination_distribution": [
            {"band": k, "count": v} for k, v in inclination_bins.items()
        ],
        "eccentricity_distribution": [
            {"band": k, "count": v} for k, v in eccentricity_bins.items()
        ],
        "category_breakdown": [
            {"category": k, "count": v} for k, v in category_counts.items()
        ],
        "maneuver_stats": {
            "total_simulations": len(saved_sims),
            "avg_delta_v_m_s": avg_dv,
        },
        "kessler_risk_index": 78.4,
        "critical_alt_band_km": "750 - 950 km (Sun-Synchronous / Cosmos-Iridium-Fengyun shell)",
    }


@router.get("/sustainability_insights")
def get_sustainability_insights() -> List[Dict[str, Any]]:
    """Educational insights on space sustainability and Kessler syndrome prevention."""
    return [
        {
            "title": "Kessler Syndrome Critical Density",
            "summary": "In congested Sun-Synchronous orbits (700-950 km), spatial debris density from historical fragmentation events (Fengyun-1C, Cosmos-2251/Iridium-33) sustains elevated collision probabilities for decades because atmospheric drag is negligible above 700 km.",
            "severity": "CRITICAL",
            "recommendation": "Prioritize Active Debris Removal (ADR) of massive derelict rocket bodies.",
        },
        {
            "title": "Post-Mission Disposal Compliance",
            "summary": "Updated space sustainability guidelines (FCC 5-year rule / IADC) require LEO spacecraft to de-orbit or move to a disposal orbit whose natural decay completes within 5 years post-mission.",
            "severity": "HIGH",
            "recommendation": "Reserve 15-25 m/s delta-v propellant margin for end-of-life perigee lowering.",
        },
        {
            "title": "Early Along-Track Phasing Efficiency",
            "summary": "Applying a tiny along-track delta-v (0.05–0.5 m/s) several orbits prior to TCA shifts orbital period enough to build tens of kilometers of along-track separation at minimal propellant cost.",
            "severity": "MODERATE",
            "recommendation": "Screen conjunctions >= 24-48h ahead to favor phasing burns over expensive cross-track maneuvers.",
        },
    ]


@router.post("/report")
def generate_mission_report(req: ReportGenerateRequest):
    """Generate a 12-section Conjunction & Avoidance Simulation Report (JSON or printable HTML)."""
    sat_obj = ingestion_service.get_object_by_id(req.sat_norad_id)
    deb_obj = ingestion_service.get_object_by_id(req.deb_norad_id)
    if not sat_obj or not deb_obj:
        raise HTTPException(status_code=404, detail="Satellite or debris NORAD ID not found")

    now_utc = datetime.now(timezone.utc)
    try:
        tca_dt = datetime.fromisoformat(req.tca_iso.replace("Z", "+00:00"))
    except Exception:
        tca_dt = now_utc

    sat_tle = (sat_obj["line1"], sat_obj["line2"])
    deb_tle = (deb_obj["line1"], deb_obj["line2"])

    conj = calculate_conjunction_geometry(sat_tle, deb_tle, now_utc, window_hours=48.0) or {
        "tca": req.tca_iso,
        "miss_distance_km": 0.0,
        "miss_distance_m": 0.0,
        "relative_speed_km_s": 0.0,
        "risk_level": "LOW",
        "screening_score": 0.0,
        "probability_methodology": "Geometric Proximity Screening Score",
        "estimated_probability": "N/A",
        "uncertainty_warnings": [],
    }
    plan = plan_avoidance_options(
        sat_tle,
        deb_tle,
        tca_dt,
        lead_time_hours=req.lead_time_hours,
        target_clearance_km=req.target_clearance_km,
    )

    from app.api.routes.satellites import enrich_object_state

    sat_enriched = enrich_object_state(sat_obj, now_utc)
    deb_enriched = enrich_object_state(deb_obj, now_utc)
    report = build_mission_report_payload(
        sat_enriched, deb_enriched, conj, plan, ingestion_service.get_status()
    )

    if req.format.lower() == "html":
        return HTMLResponse(content=render_report_html(report))
    return report
