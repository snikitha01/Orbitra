import React, { useState } from "react";
import { ConjunctionAlert, RiskThresholds, SatelliteItem } from "../types/orbitra";
import { screenConjunctionPair } from "../services/api";
import {
  ShieldAlert,
  Sliders,
  Search,
  AlertTriangle,
  Info,
  ArrowUpRight,
} from "lucide-react";

interface ConjunctionMonitorProps {
  objects: SatelliteItem[];
  alerts: ConjunctionAlert[];
  thresholds: RiskThresholds;
  onChangeThresholds: (th: RiskThresholds) => void;
  assumedSigmaKm: number | null;
  onChangeAssumedSigmaKm: (sig: number | null) => void;
  onSimulateAlert: (alert: ConjunctionAlert) => void;
  onPlanAvoidance: (alert: ConjunctionAlert) => void;
}

export const ConjunctionMonitor: React.FC<ConjunctionMonitorProps> = ({
  objects,
  alerts,
  thresholds,
  onChangeThresholds,
  assumedSigmaKm,
  onChangeAssumedSigmaKm,
  onSimulateAlert,
  onPlanAvoidance,
}) => {
  const satellites = objects.filter((o) => o.category !== "DEBRIS");
  const debrisList = objects.filter((o) => o.category === "DEBRIS");

  const [satId, setSatId] = useState<number>(satellites[0]?.norad_id ?? 25544);
  const [debId, setDebId] = useState<number>(debrisList[0]?.norad_id ?? 43013);
  const [windowHours, setWindowHours] = useState<number>(36);
  const [screening, setScreening] = useState(false);
  const [customResult, setCustomResult] = useState<ConjunctionAlert | null>(null);

  const handleCustomScreen = async () => {
    setScreening(true);
    try {
      const res = await screenConjunctionPair(
        satId,
        debId,
        windowHours,
        thresholds,
        assumedSigmaKm,
        false
      );
      setCustomResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setScreening(false);
    }
  };

  const displayList: ConjunctionAlert[] =
    customResult && customResult.status === "CONJUNCTION_DETECTED"
      ? [customResult, ...alerts.filter((a) => !(a.satellite_id === customResult.satellite_id && a.debris_id === customResult.debris_id))]
      : alerts;

  return (
    <div className="w-full h-full p-5 flex flex-col font-mono select-none overflow-y-auto space-y-4">
      {/* Header & Scientific Methodology Notice */}
      <div className="glass-panel p-4 rounded-xl border border-red-500/25 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-wider flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-400" /> CONJUNCTION MONITOR & SCREENING RADAR
            </h2>
            <p className="text-[11px] text-slate-400">
              TEME PROXIMITY SCREENING · GOLDEN-SECTION TCA REFINEMENT · TRANSPARENT RISK SCORING
            </p>
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-amber-950/30 border border-amber-500/30 text-[11px] text-amber-200 flex items-start gap-2">
          <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Scientific Transparency:</strong> Public TLE/GP data do not carry formal state covariance matrices.
            Unless you specify a parametric positional uncertainty (1σ) below for sensitivity study, ORBITRA reports a{" "}
            <strong className="text-white">Geometric Proximity Screening Score (0–100)</strong> and never presents a
            distance-based score as a certified collision probability.
          </div>
        </div>
      </div>

      {/* Configurable Thresholds & On-Demand Pair Screener */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Threshold Configuration */}
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 space-y-3 text-xs">
          <div className="font-bold text-cyan-400 flex items-center gap-1.5">
            <Sliders className="w-4 h-4" /> CONFIGURABLE SCREENING THRESHOLDS & UNCERTAINTY MODEL
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-[10px] text-red-400 block mb-1">Critical (&lt; km)</label>
              <input
                type="number"
                step="0.5"
                min="0.1"
                value={thresholds.critical_km}
                onChange={(e) =>
                  onChangeThresholds({ ...thresholds, critical_km: Math.max(0.1, Number(e.target.value)) })
                }
                className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="text-[10px] text-orange-400 block mb-1">High (&lt; km)</label>
              <input
                type="number"
                step="1"
                min="1"
                value={thresholds.high_km}
                onChange={(e) =>
                  onChangeThresholds({ ...thresholds, high_km: Math.max(0.5, Number(e.target.value)) })
                }
                className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white"
              />
            </div>
            <div>
              <label className="text-[10px] text-amber-300 block mb-1">Moderate (&lt; km)</label>
              <input
                type="number"
                step="5"
                min="2"
                value={thresholds.moderate_km}
                onChange={(e) =>
                  onChangeThresholds({ ...thresholds, moderate_km: Math.max(2, Number(e.target.value)) })
                }
                className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <label className="text-[10px] text-slate-300 flex items-center gap-2">
              <input
                type="checkbox"
                checked={assumedSigmaKm !== null}
                onChange={(e) => onChangeAssumedSigmaKm(e.target.checked ? 1.0 : null)}
                className="accent-cyan-400"
              />
              Enable Parametric 2D B-Plane Pc Sensitivity (Assumed Isotropic 1σ):
            </label>
            {assumedSigmaKm !== null && (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  step="0.25"
                  min="0.1"
                  max="10"
                  value={assumedSigmaKm}
                  onChange={(e) => onChangeAssumedSigmaKm(Math.max(0.1, Number(e.target.value)))}
                  className="w-16 bg-slate-900 border border-cyan-500/40 rounded px-2 py-1 text-cyan-300 text-[11px]"
                />
                <span className="text-[10px] text-slate-400">km</span>
              </div>
            )}
          </div>
        </div>

        {/* On-Demand Pair Screener */}
        <div className="glass-panel p-4 rounded-xl border border-cyan-500/20 space-y-3 text-xs">
          <div className="font-bold text-cyan-400 flex items-center gap-1.5">
            <Search className="w-4 h-4" /> ON-DEMAND PAIR CONJUNCTION SCREENER
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">Object A (Satellite)</label>
              <select
                value={satId}
                onChange={(e) => setSatId(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-cyan-300"
              >
                {objects.map((o) => (
                  <option key={o.norad_id} value={o.norad_id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">Object B (Debris/Target)</label>
              <select
                value={debId}
                onChange={(e) => setDebId(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-orange-300"
              >
                {objects.map((o) => (
                  <option key={o.norad_id} value={o.norad_id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">Horizon (Hours)</label>
              <select
                value={windowHours}
                onChange={(e) => setWindowHours(Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-white"
              >
                <option value={12}>12 Hours</option>
                <option value={24}>24 Hours</option>
                <option value={48}>48 Hours</option>
                <option value={72}>72 Hours</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              onClick={handleCustomScreen}
              disabled={screening}
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-bold text-xs"
            >
              {screening ? "Propagating SGP4..." : "Run Pair Screening"}
            </button>
            {customResult?.status === "CLEAR" && (
              <span className="text-[11px] text-emerald-400">{customResult.message}</span>
            )}
          </div>
        </div>
      </div>

      {/* Encounter Cards Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {displayList.map((alert, idx) => (
          <div key={idx} className="glass-panel p-4 rounded-xl border border-slate-800 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-cyan-400">{alert.satellite_name}</span>
                <span className="text-slate-500">↔</span>
                <span className="text-sm font-bold text-orange-400">{alert.debris_name}</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                  alert.risk_level === "CRITICAL"
                    ? "bg-red-500/20 text-red-300 border-red-500/50"
                    : alert.risk_level === "HIGH"
                    ? "bg-orange-500/20 text-orange-300 border-orange-500/50"
                    : alert.risk_level === "MODERATE"
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    : "bg-slate-800 text-slate-300 border-slate-700"
                }`}
              >
                {alert.risk_level} · GSS {alert.screening_score}/100
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-slate-900/70 p-3 rounded-lg border border-slate-800/80 text-[11px]">
              <div>
                <span className="text-slate-400 text-[9px] block">CLOSEST APPROACH (TCA)</span>
                <strong className="text-white">{alert.tca.substring(0, 19)} UTC</strong>
              </div>
              <div>
                <span className="text-slate-400 text-[9px] block">TIME REMAINING</span>
                <strong className="text-cyan-300">{alert.time_remaining_hours ?? "--"} h</strong>
              </div>
              <div>
                <span className="text-slate-400 text-[9px] block">MISS DISTANCE</span>
                <strong className="text-red-400">
                  {alert.miss_distance_km} km ({alert.miss_distance_m} m)
                </strong>
              </div>
              <div>
                <span className="text-slate-400 text-[9px] block">RELATIVE VELOCITY</span>
                <strong className="text-slate-100">{alert.relative_speed_km_s} km/s</strong>
              </div>
              <div>
                <span className="text-slate-400 text-[9px] block">REL POSITION (TEME)</span>
                <strong className="text-slate-300">[{alert.relative_position.join(", ")}]</strong>
              </div>
              <div>
                <span className="text-slate-400 text-[9px] block">DATA FRESHNESS</span>
                <strong className="text-slate-300">
                  {alert.tle_age_days != null ? `${alert.tle_age_days}d TLE age` : alert.source_mode}
                </strong>
              </div>
            </div>

            <div className="text-[10px] text-slate-400 space-y-1">
              <div>
                <strong className="text-slate-200">Uncertainty / Pc Note:</strong>{" "}
                {alert.estimated_probability} ({alert.probability_methodology})
              </div>
              {alert.uncertainty_warnings?.map((w, wi) => (
                <div key={wi} className="text-amber-300/90 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" /> {w}
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-800">
              <button
                onClick={() => onSimulateAlert(alert)}
                className="flex-1 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
              >
                Open Collision Simulator
              </button>
              <button
                onClick={() => onPlanAvoidance(alert)}
                className="flex-1 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold flex items-center justify-center gap-1"
              >
                Plan Avoidance Maneuver <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
