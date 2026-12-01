"""
Pydantic schemas for ORBITRA API endpoints.
"""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class OrbitalElementsSchema(BaseModel):
    semi_major_axis_km: float
    eccentricity: float
    inclination_deg: float
    raan_deg: float
    arg_perigee_deg: float
    true_anomaly_deg: float
    period_minutes: float
    apogee_alt_km: float
    perigee_alt_km: float


class ConjunctionScreeningRequest(BaseModel):
    sat_norad_id: int
    deb_norad_id: int
    window_hours: float = Field(default=48.0, ge=1.0, le=168.0)
    coarse_step_sec: float = Field(default=60.0, ge=10.0, le=300.0)
    max_screening_km: float = Field(default=500.0, ge=10.0, le=5000.0)
    critical_km: float = Field(default=1.0, gt=0.0)
    high_km: float = Field(default=5.0, gt=0.0)
    moderate_km: float = Field(default=25.0, gt=0.0)
    assumed_sigma_km: Optional[float] = Field(default=None, gt=0.0)
    include_timeline: bool = True


class AvoidancePlanRequest(BaseModel):
    sat_norad_id: int
    deb_norad_id: int
    tca_iso: str
    lead_time_hours: float = Field(default=6.0, ge=0.5, le=48.0)
    target_clearance_km: float = Field(default=25.0, ge=1.0, le=500.0)
    max_delta_v_m_s: float = Field(default=5.0, ge=0.1, le=50.0)
    save_replay: bool = True


class CustomBurnRequest(BaseModel):
    sat_norad_id: int
    deb_norad_id: int
    burn_time_iso: str
    tca_original_iso: str
    delta_v_r_m_s: float = 0.0
    delta_v_t_m_s: float = 0.0
    delta_v_n_m_s: float = 0.0
    include_j2: bool = True


class WhatIfScenarioRequest(BaseModel):
    altitude_km: float = Field(default=550.0, ge=180.0, le=36000.0)
    inclination_deg: float = Field(default=53.0, ge=0.0, le=180.0)
    velocity_offset_m_s: float = Field(default=0.0, ge=-500.0, le=500.0)
    debris_crossing_angle_deg: float = Field(default=90.0, ge=5.0, le=180.0)
    initial_miss_km: float = Field(default=0.5, ge=0.0, le=100.0)
    maneuver_delta_v_m_s: float = Field(default=1.0, ge=0.0, le=20.0)
    lead_time_hours: float = Field(default=4.0, ge=0.25, le=24.0)
    include_j2: bool = True


class ReportGenerateRequest(BaseModel):
    sat_norad_id: int
    deb_norad_id: int
    tca_iso: str
    lead_time_hours: float = 6.0
    target_clearance_km: float = 25.0
    format: str = "json"
