export interface OrbitalElements {
  semi_major_axis_km: number;
  eccentricity: number;
  inclination_deg: number;
  raan_deg: number;
  arg_perigee_deg: number;
  true_anomaly_deg: number;
  period_minutes: number;
  apogee_alt_km: number;
  perigee_alt_km: number;
}

export interface SatelliteItem {
  norad_id: number;
  name: string;
  intl_designator?: string;
  category: "STATION" | "COMMUNICATION" | "WEATHER" | "SCIENCE" | "NAVIGATION" | "DEBRIS" | "OPERATIONAL";
  status: "OPERATIONAL" | "DEFUNCT";
  regime?: "LEO" | "MEO" | "GEO" | "HEO";
  line1: string;
  line2: string;
  source: string;
  tle_epoch?: string | null;
  retrieved_at?: string;
  propagated_at_utc?: string;
  altitude_km?: number;
  velocity_km_s?: number;
  position_teme?: [number, number, number];
  velocity_teme?: [number, number, number];
  latitude_deg?: number;
  longitude_deg?: number;
  orbital_elements?: OrbitalElements;
}

export interface EncounterTimelinePoint {
  timestamp: string;
  t_rel_sec: number;
  sat_pos: [number, number, number];
  deb_pos: [number, number, number];
  sat_vel: [number, number, number];
  deb_vel: [number, number, number];
  separation_km: number;
  relative_speed_km_s: number;
}

export interface ConjunctionAlert {
  status?: string;
  message?: string;
  satellite_name: string;
  satellite_id: number;
  debris_name: string;
  debris_id: number;
  tca: string;
  time_remaining_hours?: number;
  miss_distance_km: number;
  miss_distance_m: number;
  relative_speed_km_s: number;
  tle_age_days?: number | null;
  physical_intersection?: boolean;
  risk_level: "CRITICAL" | "HIGH" | "MODERATE" | "LOW";
  screening_score: number;
  score_label?: string;
  action_required: string;
  has_covariance?: boolean;
  combined_radius_m?: number;
  estimated_probability: string;
  probability_methodology?: string;
  uncertainty_warnings?: string[];
  encounter_angle_deg: number;
  satellite_position: [number, number, number];
  debris_position: [number, number, number];
  relative_position: [number, number, number];
  relative_velocity: [number, number, number];
  source_mode?: string;
  encounter_timeline?: EncounterTimelinePoint[];
}

export interface ManeuverTrajectorySample {
  timestamp: string;
  t_from_burn_sec?: number;
  sat_pos: [number, number, number];
  orig_sat_pos?: [number, number, number];
  deb_pos: [number, number, number];
  distance_km: number;
  orig_distance_km?: number;
}

export interface CandidateManeuver {
  plan_name: string;
  maneuver_type: string;
  delta_v_m_s: [number, number, number];
  delta_v_total_m_s: number;
  result_miss_distance_km: number;
  clearance_margin_km: number;
  is_safe: boolean;
  burn_time: string;
  new_tca: string;
  semi_major_axis_change_km?: number;
  trajectory_samples?: ManeuverTrajectorySample[];
}

export interface OptimalPlan {
  plan_name: string;
  maneuver_type: string;
  delta_v_rtn_m_s: [number, number, number];
  delta_v_total_m_s: number;
  target_clearance_km: number;
  original_miss_distance_km?: number;
  achieved_miss_distance_km: number;
  clearance_gain_km?: number;
  semi_major_axis_change_km?: number;
  burn_time: string;
  burn_position_teme?: [number, number, number];
  dv_vector_teme_m_s?: [number, number, number];
  new_tca: string;
  original_pos_at_tca?: [number, number, number];
  satellite_pos_new_tca?: [number, number, number];
  debris_pos_new_tca?: [number, number, number];
  trajectory_samples?: ManeuverTrajectorySample[];
  secondary_conjunction_warnings?: string[];
}

export interface AvoidancePlanResponse {
  simulation_id?: number;
  satellite: { norad_id: number; name: string };
  debris: { norad_id: number; name: string };
  burn_time: string;
  tca_original: string;
  lead_time_hours: number;
  target_clearance_km: number;
  max_delta_v_m_s?: number;
  model_assumptions?: string[];
  candidates: CandidateManeuver[];
  optimal_plan: OptimalPlan;
}

export interface RiskThresholds {
  critical_km: number;
  high_km: number;
  moderate_km: number;
}

export interface SystemEvent {
  id: number;
  timestamp: string;
  event_type: string;
  severity: string;
  title: string;
  details: string;
  is_demo: boolean;
}

export interface SystemStatus {
  total_objects: number;
  live_objects: number;
  sample_objects: number;
  data_source: string;
  last_refresh: string;
  last_fetch_error?: string | null;
  sources_available: string[];
}
