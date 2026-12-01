"""
Pure-Python 3D Vector & Linear Algebra Helpers for ORBITRA.
Eliminates dependence on compiled BLAS/LAPACK DLLs that may be blocked
by host Application Control policies while keeping 3-vector astrodynamics fast and exact.
"""

import math
from typing import Iterable, List, Tuple

Vec3 = Tuple[float, float, float]


def vec3(v: Iterable[float]) -> Vec3:
    it = iter(v)
    return (float(next(it)), float(next(it)), float(next(it)))


def v_add(a: Iterable[float], b: Iterable[float]) -> Vec3:
    ax, ay, az = a
    bx, by, bz = b
    return (ax + bx, ay + by, az + bz)


def v_sub(a: Iterable[float], b: Iterable[float]) -> Vec3:
    ax, ay, az = a
    bx, by, bz = b
    return (ax - bx, ay - by, az - bz)


def v_scale(a: Iterable[float], s: float) -> Vec3:
    ax, ay, az = a
    return (ax * s, ay * s, az * s)


def v_dot(a: Iterable[float], b: Iterable[float]) -> float:
    ax, ay, az = a
    bx, by, bz = b
    return ax * bx + ay * by + az * bz


def v_cross(a: Iterable[float], b: Iterable[float]) -> Vec3:
    ax, ay, az = a
    bx, by, bz = b
    return (
        ay * bz - az * by,
        az * bx - ax * bz,
        ax * by - ay * bx,
    )


def v_norm(a: Iterable[float]) -> float:
    ax, ay, az = a
    return math.sqrt(ax * ax + ay * ay + az * az)


def v_unit(a: Iterable[float]) -> Vec3:
    n = v_norm(a)
    if n < 1e-15:
        return (0.0, 0.0, 0.0)
    return (a[0] / n, a[1] / n, a[2] / n) if isinstance(a, (tuple, list)) else v_scale(a, 1.0 / n)


def clip(val: float, lo: float, hi: float) -> float:
    return lo if val < lo else (hi if val > hi else val)


def mat3_mul_vec(m: List[List[float]], v: Iterable[float]) -> Vec3:
    vx, vy, vz = v
    return (
        m[0][0] * vx + m[0][1] * vy + m[0][2] * vz,
        m[1][0] * vx + m[1][1] * vy + m[1][2] * vz,
        m[2][0] * vx + m[2][1] * vy + m[2][2] * vz,
    )
