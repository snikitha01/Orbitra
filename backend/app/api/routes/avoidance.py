"""
FastAPI Routes for Collision Simulation, Avoidance Maneuver Planning,
Mission Replay History, and What-If Hypothetical Laboratory.
"""

import math
from datetime import datetime
from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException

from app.database.db import (
    list_maneuver_simulations,
    log_system_event,
    save_maneuver_simulation,
)
from app.schemas.schemas import (
    AvoidancePlanRequest,
    CustomBurnRequest,
    WhatIfScenarioRequest,
)
from app.services.astrodynamics import EARTH_MU, EARTH_RADIUS_EQUATORIAL_KM
from app.services.data_ingestion import ingestion_service
from app.services.maneuver_optimizer import (
    plan_avoidance_options,
    simulate_burn_and_encounter,
)
from app.services.orbital_propagation import numerical_propagate_rk4
from app.utils.vec3 import v_norm, v_sub

router = APIRouter()


@router.post("/plan_avoidance")
def plan_avoidance(req: AvoidancePlanRequest):
    """
    Generate candidate collision avoidance maneuvers (Prograde, Retrograde, Radial, Normal)
    and compute the optimal minimum-delta-v phasing burn.
    """
    sat_obj = ingestion_service.get_object_by_id(req.sat_norad_id)
    deb_obj = ingestion_service.get_object_by_id(req.deb_norad_id)

    if not sat_obj:
        raise HTTPException(status_code=404, detail=f"Satellite NORAD {req.sat_norad_id} not found")
    if not deb_obj:
        raise HTTPException(status_code=404, detail=f"Debris NORAD {req.deb_norad_id} not found")

    try:
        tca = datetime.fromisoformat(req.tca_iso.replace("Z", "+00:00"))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid TCA ISO format")

    sat_tle = (sat_obj["line1"], sat_obj["line2"])
    deb_tle = (deb_obj["line1"], deb_obj["line2"])
    others = [
        o for o in ingestion_service.get_all_objects()
        if o["norad_id"] not in (req.sat_norad_id, req.deb_norad_id)
    ]

    result = plan_avoidance_options(
        sat_tle,
        deb_tle,
        tca,
        lead_time_hours=req.lead_time_hours,
        target_clearance_km=req.target_clearance_km,
        max_delta_v_m_s=req.max_delta_v_m_s,
        other_objects=others[:15],
    )

    response_payload = {
        "satellite": {"norad_id": sat_obj["norad_id"], "name": sat_obj["name"]},
        "debris": {"norad_id": deb_obj["norad_id"], "name": deb_obj["name"]},
        **result,
    }

    if req.save_replay:
        opt = result["optimal_plan"]
        sim_id = save_maneuver_simulation(
            {
                "sat_norad_id": sat_obj["norad_id"],
                "sat_name": sat_obj["name"],
                "deb_norad_id": deb_obj["norad_id"],
                "deb_name": deb_obj["name"],
                "tca_original": req.tca_iso,
                "original_miss_km": opt["original_miss_distance_km"],
                "new_miss_km": opt["achieved_miss_distance_km"],
                "delta_v_total_m_s": opt["delta_v_total_m_s"],
                "maneuver_type": opt["maneuver_type"],
                "lead_time_hours": req.lead_time_hours,
                "target_clearance_km": req.target_clearance_km,
                "payload": response_payload,
            }
        )
        response_payload["simulation_id"] = sim_id
        log_system_event(
            "MANEUVER_PLANNED",
            "INFO",
            f"Avoidance Burn Computed: {sat_obj['name']}",
            f"ΔV {opt['delta_v_total_m_s']:.3f} m/s -> clearance {opt['achieved_miss_distance_km']:.2f} km (SIM #{sim_id})",
            is_demo=(sat_obj.get("source") == "BUNDLED_SAMPLE"),
        )

    return response_payload


@router.post("/custom_burn")
def custom_burn(req: CustomBurnRequest):
    """
    Simulate a user-specified maneuver burn with custom Delta-V in RTN frame.
    """
    sat_obj = ingestion_service.get_object_by_id(req.sat_norad_id)
    deb_obj = ingestion_service.get_object_by_id(req.deb_norad_id)

    if not sat_obj or not deb_obj:
        raise HTTPException(status_code=404, detail="Objects not found")

    burn_time = datetime.fromisoformat(req.burn_time_iso.replace("Z", "+00:00"))
    tca_original = datetime.fromisoformat(req.tca_original_iso.replace("Z", "+00:00"))

    sat_tle = (sat_obj["line1"], sat_obj["line2"])
    deb_tle = (deb_obj["line1"], deb_obj["line2"])

    res = simulate_burn_and_encounter(
        sat_tle,
        deb_tle,
        burn_time,
        tca_original,
        (req.delta_v_r_m_s, req.delta_v_t_m_s, req.delta_v_n_m_s),
        include_j2=req.include_j2,
    )

    return {
        "satellite_id": req.sat_norad_id,
        "debris_id": req.deb_norad_id,
        **res,
    }


@router.get("/history")
def get_maneuver_history(limit: int = 20) -> List[Dict[str, Any]]:
    """Retrieve saved avoidance simulations for Mission Replay."""
    return list_maneuver_simulations(limit=limit)


@router.post("/what_if")
def run_what_if_laboratory(req: WhatIfScenarioRequest) -> Dict[str, Any]:
    """
    Hypothetical What-If Orbital Laboratory (explicitly distinct from tracked NORAD objects).
    Constructs a synthetic circular/perturbed satellite + crossing debris at a chosen altitude
    and compares baseline vs maneuvered miss distance via Cowell RK4 propagation.
    """
    r_mag = EARTH_RADIUS_EQUATORIAL_KM + req.altitude_km
    v_circ = math.sqrt(EARTH_MU / r_mag) + (req.velocity_offset_m_s / 1000.0)
    inc_rad = math.radians(req.inclination_deg)

    # Initial satellite state at burn epoch (lead_time_hours before hypothetical TCA)
    r0_sat = (r_mag, 0.0, 0.0)
    v0_sat_base = (0.0, v_circ * math.cos(inc_rad), v_circ * math.sin(inc_rad))

    # Apply hypothetical prograde delta-V along velocity direction
    v_norm_val = v_norm(v0_sat_base)
    dv_km_s = req.maneuver_delta_v_m_s / 1000.0
    v0_sat_mod = (
        v0_sat_base[0],
        v0_sat_base[1] * (1.0 + dv_km_s / max(v_norm_val, 1e-9)),
        v0_sat_base[2] * (1.0 + dv_km_s / max(v_norm_val, 1e-9)),
    )

    duration_sec = req.lead_time_hours * 3600.0
    step_sec = 30.0

    r_base_end, _, hist_base = numerical_propagate_rk4(
        r0_sat, v0_sat_base, duration_sec, step_seconds=step_sec, include_j2=req.include_j2
    )
    r_mod_end, _, hist_mod = numerical_propagate_rk4(
        r0_sat, v0_sat_mod, duration_sec, step_seconds=step_sec, include_j2=req.include_j2
    )

    # Construct hypothetical debris crossing through r_base_end + initial_miss_km radial offset at TCA
    r_base_norm = v_norm(r_base_end)
    radial_unit = (r_base_end[0] / r_base_norm, r_base_end[1] / r_base_norm, r_base_end[2] / r_base_norm)
    r_deb_tca = (
        r_base_end[0] + radial_unit[0] * req.initial_miss_km,
        r_base_end[1] + radial_unit[1] * req.initial_miss_km,
        r_base_end[2] + radial_unit[2] * req.initial_miss_km,
    )

    # Crossing debris velocity rotated by crossing angle
    cross_rad = math.radians(req.debris_crossing_angle_deg)
    v_deb_tca = (
        v_circ * math.sin(cross_rad),
        v_circ * math.cos(cross_rad) * math.cos(inc_rad),
        v_circ * math.cos(cross_rad) * math.sin(inc_rad),
    )

    # Propagate debris backward from hypothetical TCA to burn epoch so we can compare full profiles
    _, _, hist_deb_rev = numerical_propagate_rk4(
        r_deb_tca, v_deb_tca, -duration_sec, step_seconds=step_sec, include_j2=req.include_j2
    )
    hist_deb = list(reversed(hist_deb_rev))

    min_base = float("inf")
    min_mod = float("inf")
    samples = []
    for i, (hb, hm, hd) in enumerate(zip(hist_base, hist_mod, hist_deb)):
        db = v_norm(v_sub(hb["r"], hd["r"]))
        dm = v_norm(v_sub(hm["r"], hd["r"]))
        if db < min_base:
            min_base = db
        if dm < min_mod:
            min_mod = dm
        if i % max(1, len(hist_base) // 40) == 0 or i == len(hist_base) - 1:
            samples.append(
                {
                    "t_hours": round(hb["t_sec"] / 3600.0, 2),
                    "baseline_separation_km": round(db, 3),
                    "maneuvered_separation_km": round(dm, 3),
                }
            )

    rel_speed_km_s = 2.0 * v_circ * math.sin(cross_rad / 2.0)

    return {
        "scenario_type": "HYPOTHETICAL_WHAT_IF",
        "disclaimer": "Hypothetical synthetic orbit experiment — does not correspond to a tracked NORAD catalog object.",
        "inputs": req.model_dump(),
        "orbital_speed_km_s": round(v_circ, 3),
        "relative_encounter_speed_km_s": round(rel_speed_km_s, 3),
        "baseline_min_separation_km": round(min_base, 3),
        "maneuvered_min_separation_km": round(min_mod, 3),
        "clearance_gain_km": round(min_mod - min_base, 3),
        "timeline": samples,
    }
