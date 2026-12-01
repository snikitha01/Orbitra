"""
Orbital Propagation using SGP4 for Two-Line Element sets and
Numerical High-Precision Orbit Propagation (Cowell method with J2 perturbation)
for post-maneuver trajectory propagation and encounter analysis.
"""

import math
from datetime import datetime, timezone
from typing import Any, Dict, Iterable, List, Tuple

from sgp4.api import Satrec, WGS72, jday

from app.services.astrodynamics import (
    EARTH_MU,
    EARTH_RADIUS_EQUATORIAL_KM,
    J2_PERTURBATION,
)
from app.utils.vec3 import Vec3, clip, v_add, v_cross, v_dot, v_norm, v_scale, v_sub, vec3


def parse_tle_to_satrec(line1: str, line2: str) -> Satrec:
    """Parse TLE string pair into SGP4 Satrec object."""
    return Satrec.twoline2rv(line1.strip(), line2.strip(), WGS72)


def propagate_sgp4(sat: Satrec, target_dt: datetime) -> Tuple[Vec3, Vec3, int]:
    """
    Propagate orbital state to target_dt using SGP4.
    Returns:
        r: Position vector in TEME (km)
        v: Velocity vector in TEME (km/s)
        error_code: 0 for success, non-zero for SGP4 propagation error
    """
    if target_dt.tzinfo is None:
        target_dt = target_dt.replace(tzinfo=timezone.utc)
    else:
        target_dt = target_dt.astimezone(timezone.utc)

    jd, fr = jday(
        target_dt.year,
        target_dt.month,
        target_dt.day,
        target_dt.hour,
        target_dt.minute,
        target_dt.second + target_dt.microsecond / 1e6,
    )

    e, r, v = sat.sgp4(jd, fr)
    return (float(r[0]), float(r[1]), float(r[2])), (float(v[0]), float(v[1]), float(v[2])), int(e)


def calculate_keplerian_elements(
    r: Iterable[float],
    v: Iterable[float],
    mu: float = EARTH_MU,
) -> Dict[str, float]:
    """
    Calculate classical Keplerian orbital elements from state vector (r, v in km and km/s).
    """
    r_v = vec3(r)
    v_v = vec3(v)
    r_norm = v_norm(r_v)
    v_norm_val = v_norm(v_v)

    if r_norm < 1e-6:
        return {
            "semi_major_axis_km": 0.0,
            "eccentricity": 0.0,
            "inclination_deg": 0.0,
            "raan_deg": 0.0,
            "arg_perigee_deg": 0.0,
            "true_anomaly_deg": 0.0,
            "period_minutes": 0.0,
            "apogee_alt_km": 0.0,
            "perigee_alt_km": 0.0,
        }

    h = v_cross(r_v, v_v)
    h_norm = v_norm(h)

    k_unit = (0.0, 0.0, 1.0)
    n = v_cross(k_unit, h)
    n_norm = v_norm(n)

    rv_dot = v_dot(r_v, v_v)
    term1 = v_scale(r_v, v_norm_val ** 2 - mu / r_norm)
    term2 = v_scale(v_v, rv_dot)
    e_vec = v_scale(v_sub(term1, term2), 1.0 / mu)
    e = v_norm(e_vec)

    energy = (v_norm_val ** 2) / 2.0 - (mu / r_norm)
    a = -mu / (2.0 * energy) if abs(energy) > 1e-9 else float("inf")

    i_rad = math.acos(clip(h[2] / max(h_norm, 1e-12), -1.0, 1.0))
    i_deg = math.degrees(i_rad)

    if n_norm > 1e-8:
        raan_rad = math.acos(clip(n[0] / n_norm, -1.0, 1.0))
        if n[1] < 0:
            raan_rad = 2.0 * math.pi - raan_rad
    else:
        raan_rad = 0.0
    raan_deg = math.degrees(raan_rad)

    if n_norm > 1e-8 and e > 1e-6:
        arg_p_rad = math.acos(clip(v_dot(n, e_vec) / (n_norm * e), -1.0, 1.0))
        if e_vec[2] < 0:
            arg_p_rad = 2.0 * math.pi - arg_p_rad
    else:
        arg_p_rad = 0.0
    arg_p_deg = math.degrees(arg_p_rad)

    if e > 1e-6:
        nu_rad = math.acos(clip(v_dot(e_vec, r_v) / (e * r_norm), -1.0, 1.0))
        if rv_dot < 0:
            nu_rad = 2.0 * math.pi - nu_rad
    else:
        nu_rad = 0.0
    nu_deg = math.degrees(nu_rad)

    if a > 0 and not math.isinf(a):
        period_min = 2.0 * math.pi * math.sqrt((a ** 3) / mu) / 60.0
        perigee_alt = a * (1.0 - e) - EARTH_RADIUS_EQUATORIAL_KM
        apogee_alt = a * (1.0 + e) - EARTH_RADIUS_EQUATORIAL_KM
    else:
        period_min = 0.0
        perigee_alt = r_norm - EARTH_RADIUS_EQUATORIAL_KM
        apogee_alt = r_norm - EARTH_RADIUS_EQUATORIAL_KM

    return {
        "semi_major_axis_km": round(a, 3),
        "eccentricity": round(e, 6),
        "inclination_deg": round(i_deg, 3),
        "raan_deg": round(raan_deg, 3),
        "arg_perigee_deg": round(arg_p_deg, 3),
        "true_anomaly_deg": round(nu_deg, 3),
        "period_minutes": round(period_min, 2),
        "apogee_alt_km": round(apogee_alt, 2),
        "perigee_alt_km": round(perigee_alt, 2),
    }


def gravitational_acceleration_j2(r: Iterable[float], include_j2: bool = True) -> Vec3:
    """
    Calculate two-body acceleration with optional J2 oblateness perturbation in ECI/TEME frame.
    r: position in km
    Returns acceleration in km/s^2
    """
    rx, ry, rz = vec3(r)
    r2 = rx * rx + ry * ry + rz * rz
    r_norm = math.sqrt(r2)
    r3 = r2 * r_norm

    ax = -EARTH_MU * rx / r3
    ay = -EARTH_MU * ry / r3
    az = -EARTH_MU * rz / r3

    if not include_j2:
        return (ax, ay, az)

    r5 = r3 * r2
    factor = 1.5 * J2_PERTURBATION * EARTH_MU * (EARTH_RADIUS_EQUATORIAL_KM ** 2) / r5
    z2 = rz * rz

    ax += factor * rx * (5.0 * z2 / r2 - 1.0)
    ay += factor * ry * (5.0 * z2 / r2 - 1.0)
    az += factor * rz * (5.0 * z2 / r2 - 3.0)

    return (ax, ay, az)


def numerical_propagate_rk4(
    r0: Iterable[float],
    v0: Iterable[float],
    duration_seconds: float,
    step_seconds: float = 30.0,
    include_j2: bool = True,
) -> Tuple[Vec3, Vec3, List[Dict[str, Any]]]:
    """
    Numerical Cowell propagation with RK4 integrator incorporating Earth gravity + optional J2 perturbation.
    """
    num_steps = max(1, int(math.ceil(abs(duration_seconds) / step_seconds)))
    dt = math.copysign(step_seconds, duration_seconds)

    r = vec3(r0)
    v = vec3(v0)
    history: List[Dict[str, Any]] = []

    for step in range(num_steps + 1):
        t_sec = step * dt
        history.append(
            {
                "t_sec": t_sec,
                "r": [r[0], r[1], r[2]],
                "v": [v[0], v[1], v[2]],
                "alt_km": v_norm(r) - EARTH_RADIUS_EQUATORIAL_KM,
                "speed_km_s": v_norm(v),
            }
        )
        if step == num_steps:
            break

        k1_v = gravitational_acceleration_j2(r, include_j2=include_j2)
        k1_r = v

        k2_v = gravitational_acceleration_j2(v_add(r, v_scale(k1_r, 0.5 * dt)), include_j2=include_j2)
        k2_r = v_add(v, v_scale(k1_v, 0.5 * dt))

        k3_v = gravitational_acceleration_j2(v_add(r, v_scale(k2_r, 0.5 * dt)), include_j2=include_j2)
        k3_r = v_add(v, v_scale(k2_v, 0.5 * dt))

        k4_v = gravitational_acceleration_j2(v_add(r, v_scale(k3_r, dt)), include_j2=include_j2)
        k4_r = v_add(v, v_scale(k3_v, dt))

        dr = v_scale(
            v_add(v_add(k1_r, v_scale(k2_r, 2.0)), v_add(v_scale(k3_r, 2.0), k4_r)),
            dt / 6.0,
        )
        dv = v_scale(
            v_add(v_add(k1_v, v_scale(k2_v, 2.0)), v_add(v_scale(k3_v, 2.0), k4_v)),
            dt / 6.0,
        )
        r = v_add(r, dr)
        v = v_add(v, dv)

    return r, v, history
