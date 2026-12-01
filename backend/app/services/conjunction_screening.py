"""
Conjunction Screening and Collision Risk Evaluation.

Rigorous astrodynamics screening:
1. Perigee/apogee altitude band pre-filter (spatial overlap screening) to avoid unnecessary pairwise propagation.
2. Propagate both objects to comparable future UTC timestamps in TEME.
3. Coarse screening step to find local minima in relative separation.
4. Golden-section refinement for Time of Closest Approach (TCA) and Miss Distance.
5. Relative velocity and encounter geometry computation.
6. Transparent risk evaluation via collision_risk.assess_conjunction_risk.
"""

import math
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.services.astrodynamics import DEFAULT_DEBRIS_RADIUS_M, DEFAULT_SATELLITE_RADIUS_M
from app.services.collision_risk import DEFAULT_RISK_THRESHOLDS_KM, assess_conjunction_risk
from app.services.orbital_propagation import (
    calculate_keplerian_elements,
    parse_tle_to_satrec,
    propagate_sgp4,
)
from app.services.tle_parser import parse_tle_epoch
from app.utils.vec3 import clip, v_dot, v_norm, v_scale, v_sub


def check_altitude_band_overlap(
    sat_tle: Tuple[str, str],
    deb_tle: Tuple[str, str],
    ref_dt: datetime,
    margin_km: float = 150.0,
) -> bool:
    """
    Fast perigee/apogee shell filter before running time-series conjunction propagation.
    Returns True if orbital altitude bands could plausibly overlap within margin_km.
    """
    try:
        s1 = parse_tle_to_satrec(sat_tle[0], sat_tle[1])
        s2 = parse_tle_to_satrec(deb_tle[0], deb_tle[1])
        r1, v1, e1 = propagate_sgp4(s1, ref_dt)
        r2, v2, e2 = propagate_sgp4(s2, ref_dt)
        if e1 != 0 or e2 != 0:
            return True
        k1 = calculate_keplerian_elements(r1, v1)
        k2 = calculate_keplerian_elements(r2, v2)
        min1, max1 = k1["perigee_alt_km"] - margin_km, k1["apogee_alt_km"] + margin_km
        min2, max2 = k2["perigee_alt_km"] - margin_km, k2["apogee_alt_km"] + margin_km
        return max1 >= min2 and max2 >= min1
    except Exception:
        return True


def calculate_conjunction_geometry(
    sat_tle: Tuple[str, str],
    deb_tle: Tuple[str, str],
    start_dt: datetime,
    window_hours: float = 36.0,
    coarse_step_sec: float = 60.0,
    max_screening_km: float = 500.0,
    thresholds_km: Optional[Dict[str, float]] = None,
    assumed_sigma_km: Optional[float] = None,
    include_timeline: bool = False,
) -> Optional[Dict[str, Any]]:
    """
    Screen and refine close approach encounter between two space objects.
    """
    sat1 = parse_tle_to_satrec(sat_tle[0], sat_tle[1])
    sat2 = parse_tle_to_satrec(deb_tle[0], deb_tle[1])

    total_seconds = int(window_hours * 3600.0)
    num_steps = max(10, int(total_seconds / coarse_step_sec))

    times = [start_dt + timedelta(seconds=i * coarse_step_sec) for i in range(num_steps + 1)]
    min_dist = float("inf")
    best_time_idx = -1

    # 1. Coarse search
    for idx, dt in enumerate(times):
        r1, _, e1 = propagate_sgp4(sat1, dt)
        r2, _, e2 = propagate_sgp4(sat2, dt)
        if e1 != 0 or e2 != 0:
            continue

        dist = v_norm(v_sub(r1, r2))
        if dist < min_dist:
            min_dist = dist
            best_time_idx = idx

    if best_time_idx == -1 or min_dist > max_screening_km:
        return None

    # 2. Refine TCA using Golden Section Search around coarse minimum
    t_center = times[best_time_idx]
    t_left = max(start_dt, t_center - timedelta(seconds=coarse_step_sec))
    t_right = min(times[-1], t_center + timedelta(seconds=coarse_step_sec))

    for _ in range(14):
        dt_span = (t_right - t_left).total_seconds()
        if dt_span < 0.05:
            break
        t1 = t_left + timedelta(seconds=dt_span * 0.381966)
        t2 = t_left + timedelta(seconds=dt_span * 0.618034)

        pos1_a, _, _ = propagate_sgp4(sat1, t1)
        pos2_a, _, _ = propagate_sgp4(sat2, t1)
        d1 = v_norm(v_sub(pos1_a, pos2_a))

        pos1_b, _, _ = propagate_sgp4(sat1, t2)
        pos2_b, _, _ = propagate_sgp4(sat2, t2)
        d2 = v_norm(v_sub(pos1_b, pos2_b))

        if d1 < d2:
            t_right = t2
        else:
            t_left = t1

    tca = t_left + timedelta(seconds=(t_right - t_left).total_seconds() / 2.0)

    # Accurate state at TCA
    r_sat, v_sat, _ = propagate_sgp4(sat1, tca)
    r_deb, v_deb, _ = propagate_sgp4(sat2, tca)

    rel_r = v_sub(r_sat, r_deb)  # km
    rel_v = v_sub(v_sat, v_deb)  # km/s
    miss_distance_km = v_norm(rel_r)
    rel_speed_km_s = v_norm(rel_v)

    unit_rel_r = v_scale(rel_r, 1.0 / (miss_distance_km + 1e-12))
    unit_rel_v = v_scale(rel_v, 1.0 / (rel_speed_km_s + 1e-12))
    approach_angle_deg = math.degrees(
        math.acos(clip(abs(v_dot(unit_rel_r, unit_rel_v)), 0.0, 1.0))
    )

    # Check TLE freshness
    ep1 = parse_tle_epoch(sat_tle[0])
    ep2 = parse_tle_epoch(deb_tle[0])
    tle_age_days = None
    if ep1 and ep2:
        older = min(ep1, ep2)
        tle_age_days = max(0.0, (start_dt - older).total_seconds() / 86400.0)

    risk = assess_conjunction_risk(
        miss_distance_km=miss_distance_km,
        rel_speed_km_s=rel_speed_km_s,
        tle_age_days=tle_age_days,
        has_covariance=False,
        assumed_sigma_km=assumed_sigma_km,
        thresholds_km=thresholds_km or DEFAULT_RISK_THRESHOLDS_KM,
    )

    time_remaining_sec = (tca - start_dt).total_seconds()
    combined_radius_km = (DEFAULT_SATELLITE_RADIUS_M + DEFAULT_DEBRIS_RADIUS_M) / 1000.0

    result: Dict[str, Any] = {
        "tca": tca.isoformat(),
        "time_remaining_hours": round(time_remaining_sec / 3600.0, 2),
        "miss_distance_km": round(miss_distance_km, 4),
        "miss_distance_m": round(miss_distance_km * 1000.0, 1),
        "relative_speed_km_s": round(rel_speed_km_s, 4),
        "tle_age_days": round(tle_age_days, 1) if tle_age_days is not None else None,
        "physical_intersection": miss_distance_km <= combined_radius_km,
        "encounter_angle_deg": round(approach_angle_deg, 2),
        "satellite_position": [round(float(x), 3) for x in r_sat],
        "debris_position": [round(float(x), 3) for x in r_deb],
        "relative_position": [round(float(x), 3) for x in rel_r],
        "relative_velocity": [round(float(x), 3) for x in rel_v],
        **risk,
    }

    if include_timeline:
        # Build high-resolution +/- 45 min encounter timeline around TCA for 3D simulator
        half_win_sec = 2700.0
        sample_step = 45.0
        timeline = []
        t_cur = tca - timedelta(seconds=half_win_sec)
        t_end = tca + timedelta(seconds=half_win_sec)
        while t_cur <= t_end:
            rs, vs, es = propagate_sgp4(sat1, t_cur)
            rd, vd, ed = propagate_sgp4(sat2, t_cur)
            if es == 0 and ed == 0:
                sep = v_norm(v_sub(rs, rd))
                rv = v_norm(v_sub(vs, vd))
                timeline.append(
                    {
                        "timestamp": t_cur.isoformat(),
                        "t_rel_sec": round((t_cur - tca).total_seconds(), 1),
                        "sat_pos": [round(rs[0], 3), round(rs[1], 3), round(rs[2], 3)],
                        "deb_pos": [round(rd[0], 3), round(rd[1], 3), round(rd[2], 3)],
                        "sat_vel": [round(vs[0], 4), round(vs[1], 4), round(vs[2], 4)],
                        "deb_vel": [round(vd[0], 4), round(vd[1], 4), round(vd[2], 4)],
                        "separation_km": round(sep, 4),
                        "relative_speed_km_s": round(rv, 4),
                    }
                )
            t_cur += timedelta(seconds=sample_step)
        result["encounter_timeline"] = timeline

    return result
