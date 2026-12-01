"""
Coordinate transformations across TEME (True Equator, Mean Equinox),
ECI (J2000), ECEF (Earth-Centered, Earth-Fixed), and Geodetic Coordinates (Lat, Lon, Alt).
"""

import math
from datetime import datetime, timezone
from typing import Iterable, Tuple

from app.services.astrodynamics import (
    EARTH_RADIUS_EQUATORIAL_KM,
    EARTH_RADIUS_POLAR_KM,
    EARTH_ROTATION_RATE_RAD_S,
)
from app.utils.vec3 import Vec3, mat3_mul_vec, v_cross, v_sub, vec3


def datetime_to_jd(dt: datetime) -> float:
    """Convert UTC datetime to Julian Date."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)

    year = dt.year
    month = dt.month
    day = dt.day + (dt.hour + (dt.minute + (dt.second + dt.microsecond / 1e6) / 60.0) / 60.0) / 24.0

    if month <= 2:
        year -= 1
        month += 12

    A = math.floor(year / 100.0)
    B = 2 - A + math.floor(A / 4.0)
    jd = math.floor(365.25 * (year + 4716)) + math.floor(30.6001 * (month + 1)) + day + B - 1524.5
    return jd


def gmst_from_jd(jd: float) -> float:
    """
    Calculate Greenwich Mean Sidereal Time in radians for a given Julian Date.
    Formula based on IAU-82 / Vallado.
    """
    T = (jd - 2451545.0) / 36525.0
    gmst_sec = 24110.54841 + 8640184.812866 * T + 0.093104 * (T ** 2) - 6.2e-6 * (T ** 3)
    gmst_rad = ((gmst_sec % 86400.0) / 86400.0) * 2.0 * math.pi
    if gmst_rad < 0:
        gmst_rad += 2.0 * math.pi
    return gmst_rad


def teme_to_ecef(r_teme: Iterable[float], v_teme: Iterable[float], dt: datetime) -> Tuple[Vec3, Vec3]:
    """
    Transform position (km) and velocity (km/s) from TEME (SGP4 native frame)
    to ECEF (Earth-Centered Earth-Fixed) using GMST rotation.
    """
    jd = datetime_to_jd(dt)
    theta = gmst_from_jd(jd)
    cos_t = math.cos(theta)
    sin_t = math.sin(theta)

    R_z = [
        [cos_t, sin_t, 0.0],
        [-sin_t, cos_t, 0.0],
        [0.0, 0.0, 1.0],
    ]

    r_ecef = mat3_mul_vec(R_z, r_teme)
    omega_vec = (0.0, 0.0, EARTH_ROTATION_RATE_RAD_S)
    v_rot = mat3_mul_vec(R_z, v_teme)
    v_ecef = v_sub(v_rot, v_cross(omega_vec, r_ecef))

    return r_ecef, v_ecef


def ecef_to_geodetic(r_ecef: Iterable[float]) -> Tuple[float, float, float]:
    """
    Convert ECEF Cartesian coordinates (x, y, z in km) to Geodetic (Lat, Lon in deg, Alt in km)
    using Bowring's method for WGS-84.
    """
    x, y, z = vec3(r_ecef)
    a = EARTH_RADIUS_EQUATORIAL_KM
    b = EARTH_RADIUS_POLAR_KM
    e2 = 1.0 - (b ** 2 / a ** 2)
    ep2 = (a ** 2 - b ** 2) / (b ** 2)

    p = math.sqrt(x ** 2 + y ** 2)
    if p < 1e-6:
        lat = math.copysign(math.pi / 2.0, z)
        lon = 0.0
        alt = abs(z) - b
        return math.degrees(lat), math.degrees(lon), alt

    theta = math.atan2(z * a, p * b)
    lat = math.atan2(z + ep2 * b * (math.sin(theta) ** 3), p - e2 * a * (math.cos(theta) ** 3))
    lon = math.atan2(y, x)

    N = a / math.sqrt(1.0 - e2 * (math.sin(lat) ** 2))
    alt = (p / math.cos(lat)) - N

    lat_deg = math.degrees(lat)
    lon_deg = (math.degrees(lon) + 180.0) % 360.0 - 180.0
    return lat_deg, lon_deg, alt


def teme_to_eci_j2000(r_teme: Iterable[float], v_teme: Iterable[float], dt: datetime) -> Tuple[Vec3, Vec3]:
    """
    Quasi-inertial alignment from TEME to ECI J2000 for 3D screening visualization.
    (Precession-nutation offset is sub-degree over short tactical windows.)
    """
    return vec3(r_teme), vec3(v_teme)
