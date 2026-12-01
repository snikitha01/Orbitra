"""
Collision Avoidance Maneuver Planning and Numerical Optimization Engine.

Core capabilities:
1. Construct Local Vertical Local Horizontal (LVLH / RTN) coordinate frame:
   - Radial (R): along position vector away from Earth center.
   - In-track / Along-track (T): u_n x u_r.
   - Cross-track / Normal (N/W): along angular momentum vector h = r x v.
2. Apply delta-v impulses in Prograde (+T), Retrograde (-T), Radial (+/-R), or Normal (+/-N).
3. Propagate post-burn state vector numerically using Cowell RK4 + J2 perturbation model.
4. Propagate baseline (unmaneuvered) trajectory on the exact same Cowell RK4 + J2 integrator
   for fair, apples-to-apples before/after trajectory comparison.
5. Multi-candidate evaluation and Golden-Section numerical optimization
   for minimal delta-v phasing maneuver satisfying safety clearance constraints.
"""

import math
from datetime import datetime, timedelta
from typing import Any, Dict, Iterable, List, Optional, Tuple

from app.services.orbital_propagation import (
    calculate_keplerian_elements,
    numerical_propagate_rk4,
    parse_tle_to_satrec,
    propagate_sgp4,
)
from app.services.pure_optimizer import golden_section_search
from app.utils.vec3 import Vec3, v_add, v_cross, v_norm, v_scale, v_sub, vec3


def build_lvlh_basis(r: Iterable[float], v: Iterable[float]) -> Tuple[Vec3, Vec3, Vec3]:
    """
    Build orthonormal basis for RTN / LVLH frame:
    - u_r: unit radial vector (r / |r|)
    - u_n: unit normal / cross-track vector (r x v / |r x v|)
    - u_t: unit along-track / in-track vector (u_n x u_r)
    """
    rv = vec3(r)
    vv = vec3(v)
    r_norm = v_norm(rv)
    u_r = v_scale(rv, 1.0 / max(r_norm, 1e-12))
    h = v_cross(rv, vv)
    h_norm = v_norm(h)
    u_n = v_scale(h, 1.0 / max(h_norm, 1e-12))
    u_t = v_cross(u_n, u_r)
    return u_r, u_t, u_n


def simulate_burn_and_encounter(
    sat_tle: Tuple[str, str],
    deb_tle: Tuple[str, str],
    burn_time: datetime,
    tca_original: datetime,
    delta_v_rtn: Iterable[float],  # [delta_v_r, delta_v_t, delta_v_n] in m/s
    include_j2: bool = True,
    horizon_after_tca_sec: float = 3600.0,
) -> Dict[str, Any]:
    """
    Simulates a maneuver impulse at burn_time, propagates both original & modified states
    using Cowell RK4 (+ J2), and calculates new closest approach distance relative to debris.
    """
    dv_rtn = vec3(delta_v_rtn)
    sat = parse_tle_to_satrec(sat_tle[0], sat_tle[1])
    deb = parse_tle_to_satrec(deb_tle[0], deb_tle[1])

    r_burn, v_burn, err = propagate_sgp4(sat, burn_time)
    if err != 0:
        raise ValueError(f"SGP4 error {err} at burn time")

    u_r, u_t, u_n = build_lvlh_basis(r_burn, v_burn)

    # Convert delta-V from m/s to km/s in TEME/inertial frame
    dv_teme_kms = v_scale(
        v_add(
            v_add(v_scale(u_r, dv_rtn[0]), v_scale(u_t, dv_rtn[1])),
            v_scale(u_n, dv_rtn[2]),
        ),
        1.0 / 1000.0,
    )
    v_burn_modified = v_add(v_burn, dv_teme_kms)

    duration_to_tca = max(600.0, (tca_original - burn_time).total_seconds())
    sim_duration = duration_to_tca + horizon_after_tca_sec
    step_sec = 45.0

    # Propagate modified orbit numerically
    _, _, mod_history = numerical_propagate_rk4(
        r_burn, v_burn_modified, sim_duration, step_seconds=step_sec, include_j2=include_j2
    )
    # Propagate baseline (0 delta-v) orbit with same integrator for consistent comparison
    _, _, base_history = numerical_propagate_rk4(
        r_burn, v_burn, sim_duration, step_seconds=step_sec, include_j2=include_j2
    )

    min_mod_dist = float("inf")
    min_base_dist = float("inf")
    best_mod_time = tca_original
    best_base_time = tca_original
    pos_sat_mod_tca = None
    pos_deb_mod_tca = None
    pos_sat_base_tca = None

    trajectory_points: List[Dict[str, Any]] = []

    for mod_pt, base_pt in zip(mod_history, base_history):
        t_sec = mod_pt["t_sec"]
        step_dt = burn_time + timedelta(seconds=t_sec)
        r_sat_mod = vec3(mod_pt["r"])
        r_sat_base = vec3(base_pt["r"])

        r_deb, _, _ = propagate_sgp4(deb, step_dt)
        dist_mod = v_norm(v_sub(r_sat_mod, r_deb))
        dist_base = v_norm(v_sub(r_sat_base, r_deb))

        trajectory_points.append(
            {
                "timestamp": step_dt.isoformat(),
                "t_from_burn_sec": round(t_sec, 1),
                "sat_pos": [round(x, 2) for x in r_sat_mod],
                "orig_sat_pos": [round(x, 2) for x in r_sat_base],
                "deb_pos": [round(x, 2) for x in r_deb],
                "distance_km": round(dist_mod, 3),
                "orig_distance_km": round(dist_base, 3),
            }
        )

        if dist_mod < min_mod_dist:
            min_mod_dist = dist_mod
            best_mod_time = step_dt
            pos_sat_mod_tca = r_sat_mod
            pos_deb_mod_tca = r_deb

        if dist_base < min_base_dist:
            min_base_dist = dist_base
            best_base_time = step_dt
            pos_sat_base_tca = r_sat_base

    dv_magnitude_m_s = v_norm(dv_rtn)
    # Compute post-burn Keplerian elements at burn epoch
    orig_kep = calculate_keplerian_elements(r_burn, v_burn)
    mod_kep = calculate_keplerian_elements(r_burn, v_burn_modified)

    stride = max(1, len(trajectory_points) // 60)
    sampled = trajectory_points[::stride]
    if trajectory_points and sampled[-1] != trajectory_points[-1]:
        sampled.append(trajectory_points[-1])

    return {
        "burn_time": burn_time.isoformat(),
        "burn_position_teme": [round(x, 3) for x in r_burn],
        "dv_vector_teme_m_s": [round(x * 1000.0, 4) for x in dv_teme_kms],
        "delta_v_rtn_m_s": [round(x, 4) for x in dv_rtn],
        "delta_v_total_m_s": round(dv_magnitude_m_s, 4),
        "original_tca_rk4": best_base_time.isoformat(),
        "original_miss_distance_km": round(min_base_dist, 4),
        "new_tca": best_mod_time.isoformat(),
        "new_miss_distance_km": round(min_mod_dist, 4),
        "new_miss_distance_m": round(min_mod_dist * 1000.0, 1),
        "clearance_gain_km": round(min_mod_dist - min_base_dist, 4),
        "semi_major_axis_change_km": round(
            mod_kep["semi_major_axis_km"] - orig_kep["semi_major_axis_km"], 4
        ),
        "original_pos_at_tca": [round(x, 3) for x in pos_sat_base_tca] if pos_sat_base_tca else [],
        "satellite_pos_new_tca": [round(x, 3) for x in pos_sat_mod_tca] if pos_sat_mod_tca else [],
        "debris_pos_new_tca": [round(x, 3) for x in pos_deb_mod_tca] if pos_deb_mod_tca else [],
        "trajectory_samples": sampled,
    }


def plan_avoidance_options(
    sat_tle: Tuple[str, str],
    deb_tle: Tuple[str, str],
    tca_original: datetime,
    lead_time_hours: float = 6.0,
    target_clearance_km: float = 25.0,
    max_delta_v_m_s: float = 5.0,
    other_objects: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Generate and rank candidate avoidance maneuvers across prograde, retrograde, radial, and normal directions,
    plus run numerical minimization for the minimal delta-v phasing solution.
    """
    burn_time = tca_original - timedelta(hours=lead_time_hours)
    candidates = []

    test_plans = [
        {"name": "Prograde Micro-Burn (+T)", "dv": [0.0, 0.25, 0.0], "type": "PROGRADE"},
        {"name": "Prograde Standard Burn (+T)", "dv": [0.0, 0.85, 0.0], "type": "PROGRADE"},
        {"name": "Retrograde Micro-Burn (-T)", "dv": [0.0, -0.25, 0.0], "type": "RETROGRADE"},
        {"name": "Retrograde Standard Burn (-T)", "dv": [0.0, -0.85, 0.0], "type": "RETROGRADE"},
        {"name": "Radial-Out Burn (+R)", "dv": [1.5, 0.0, 0.0], "type": "RADIAL"},
        {"name": "Out-of-Plane Normal (+N)", "dv": [0.0, 0.0, 2.0], "type": "NORMAL"},
    ]

    for plan in test_plans:
        if v_norm(plan["dv"]) > max_delta_v_m_s + 1e-6:
            continue
        try:
            res = simulate_burn_and_encounter(
                sat_tle, deb_tle, burn_time, tca_original, plan["dv"]
            )
            candidates.append(
                {
                    "plan_name": plan["name"],
                    "maneuver_type": plan["type"],
                    "delta_v_m_s": plan["dv"],
                    "delta_v_total_m_s": res["delta_v_total_m_s"],
                    "result_miss_distance_km": res["new_miss_distance_km"],
                    "clearance_margin_km": round(res["new_miss_distance_km"] - target_clearance_km, 2),
                    "is_safe": res["new_miss_distance_km"] >= target_clearance_km,
                    "burn_time": res["burn_time"],
                    "new_tca": res["new_tca"],
                    "semi_major_axis_change_km": res["semi_major_axis_change_km"],
                    "trajectory_samples": res["trajectory_samples"],
                }
            )
        except Exception:
            continue

    # Numerical optimization over prograde (+T) and retrograde (-T) phasing burns
    def objective_cost(dv_t_val: float) -> float:
        try:
            r_mod = simulate_burn_and_encounter(
                sat_tle, deb_tle, burn_time, tca_original, (0.0, dv_t_val, 0.0)
            )
            dist = r_mod["new_miss_distance_km"]
            penalty = max(0.0, target_clearance_km - dist) * 100.0
            return abs(dv_t_val) + penalty
        except Exception:
            return 1e6

    best_pos = golden_section_search(objective_cost, 0.02, min(max_delta_v_m_s, 3.5), tol=5e-3, max_iter=25)
    best_neg = golden_section_search(objective_cost, -min(max_delta_v_m_s, 3.5), -0.02, tol=5e-3, max_iter=25)
    best_dvt = best_pos if objective_cost(best_pos) <= objective_cost(best_neg) else best_neg

    optimal_sim = simulate_burn_and_encounter(
        sat_tle, deb_tle, burn_time, tca_original, (0.0, best_dvt, 0.0)
    )

    # Secondary conjunction check along modified trajectory at new TCA against catalog objects
    secondary_warnings: List[str] = []
    if other_objects and optimal_sim["satellite_pos_new_tca"]:
        new_tca_dt = datetime.fromisoformat(optimal_sim["new_tca"])
        mod_r = vec3(optimal_sim["satellite_pos_new_tca"])
        for obj in other_objects:
            try:
                other_rec = parse_tle_to_satrec(obj["line1"], obj["line2"])
                or_pos, _, oerr = propagate_sgp4(other_rec, new_tca_dt)
                if oerr == 0:
                    d_other = v_norm(v_sub(mod_r, or_pos))
                    if d_other < 25.0:
                        secondary_warnings.append(
                            f"Secondary proximity alert: {d_other:.2f} km from {obj['name']} (NORAD {obj['norad_id']}) near modified TCA."
                        )
            except Exception:
                continue

    optimal_plan = {
        "plan_name": "Optimized Autonomous Solution (Min-Fuel Phasing)",
        "maneuver_type": "OPTIMIZED_PROGRADE" if best_dvt >= 0 else "OPTIMIZED_RETROGRADE",
        "delta_v_rtn_m_s": [0.0, round(best_dvt, 4), 0.0],
        "delta_v_total_m_s": round(abs(best_dvt), 4),
        "target_clearance_km": target_clearance_km,
        "original_miss_distance_km": optimal_sim["original_miss_distance_km"],
        "achieved_miss_distance_km": optimal_sim["new_miss_distance_km"],
        "clearance_gain_km": optimal_sim["clearance_gain_km"],
        "semi_major_axis_change_km": optimal_sim["semi_major_axis_change_km"],
        "burn_time": optimal_sim["burn_time"],
        "burn_position_teme": optimal_sim["burn_position_teme"],
        "dv_vector_teme_m_s": optimal_sim["dv_vector_teme_m_s"],
        "new_tca": optimal_sim["new_tca"],
        "original_pos_at_tca": optimal_sim["original_pos_at_tca"],
        "satellite_pos_new_tca": optimal_sim["satellite_pos_new_tca"],
        "debris_pos_new_tca": optimal_sim["debris_pos_new_tca"],
        "trajectory_samples": optimal_sim["trajectory_samples"],
        "secondary_conjunction_warnings": secondary_warnings,
    }

    return {
        "burn_time": burn_time.isoformat(),
        "tca_original": tca_original.isoformat(),
        "lead_time_hours": lead_time_hours,
        "target_clearance_km": target_clearance_km,
        "max_delta_v_m_s": max_delta_v_m_s,
        "model_assumptions": [
            "Impulsive delta-v instantaneous burn approximation in LVLH/RTN frame.",
            "Post-burn trajectory integrated via Cowell 4th-order Runge-Kutta (45s step) with Earth central gravity + J2 oblateness.",
            "Atmospheric drag, solar radiation pressure (SRP), and third-body lunisolar perturbations omitted in short-horizon trade-space.",
            "RESEARCH & EDUCATIONAL SIMULATION ONLY — not certified operational flight commands.",
        ],
        "candidates": candidates,
        "optimal_plan": optimal_plan,
    }
