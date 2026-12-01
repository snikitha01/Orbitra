"""
ORBITRA Astrodynamics Constants and Reference System Definitions.

Units:
- Distance: kilometers (km) and meters (m) as explicitly denoted.
- Time: seconds (s), Julian dates, UTC timestamps.
- Velocity: km/s or m/s.
- Angles: radians (or degrees for input TLE parameters).
"""

# WGS84 & Gravitational Constants
EARTH_MU = 398600.4418  # Standard gravitational parameter of Earth (km^3 / s^2)
EARTH_RADIUS_EQUATORIAL_KM = 6378.137  # Earth equatorial radius (km)
EARTH_RADIUS_POLAR_KM = 6356.7523  # Earth polar radius (km)
EARTH_ROTATION_RATE_RAD_S = 7.2921159e-5  # Earth angular velocity (rad/s)
J2_PERTURBATION = 1.08262668e-3  # Second zonal harmonic J2
SPEED_OF_LIGHT_KM_S = 299792.458

# Standard orbital regime definitions by altitude (km)
LEO_MAX_ALTITUDE_KM = 2000.0
MEO_MIN_ALTITUDE_KM = 2000.0
MEO_MAX_ALTITUDE_KM = 35786.0 - 200.0
GEO_TARGET_ALTITUDE_KM = 35786.0
GEO_BAND_KM = 300.0  # GEO +/- band
HEO_ECCENTRICITY_THRESHOLD = 0.25

# Hard-body radius standard estimates for collision cross-section screening (meters)
DEFAULT_SATELLITE_RADIUS_M = 5.0
DEFAULT_DEBRIS_RADIUS_M = 0.5
