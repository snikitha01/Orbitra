import React from "react";
import { SatelliteItem } from "../../types/orbitra";
import { X, Navigation, Activity, Compass, Shield } from "lucide-react";

interface ObjectDetailPanelProps {
  object: SatelliteItem | null;
  onClose: () => void;
  onSelectForSimulation?: (obj: SatelliteItem) => void;
}

export const ObjectDetailPanel: React.FC<ObjectDetailPanelProps> = ({
  object,
  onClose,
  onSelectForSimulation
}) => {
  if (!object) return null;

  const isDebris = object.category === "DEBRIS";
  const elem = object.orbital_elements;

  return (
    <div className="absolute right-4 top-4 bottom-4 w-96 glass-panel-glow rounded-xl p-5 flex flex-col z-20 border border-cyan-500/30 font-mono text-xs overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-cyan-500/20 mb-4">
        <div>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
              isDebris
                ? "bg-orange-500/20 text-orange-400 border border-orange-500/30"
                : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30"
            }`}
          >
            {object.category}
          </span>
          <h2 className="text-base font-bold text-white mt-1.5">{object.name}</h2>
          <p className="text-[10px] text-slate-400">NORAD ID: {object.norad_id} | {object.intl_designator || "N/A"}</p>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/60"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Real-time State Vectors */}
      <div className="space-y-3 mb-4">
        <h3 className="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5" /> Instantaneous State (TEME)
        </h3>
        <div className="grid grid-cols-2 gap-2 bg-slate-900/60 p-3 rounded-lg border border-slate-800">
          <div>
            <span className="text-slate-400 text-[10px]">Altitude</span>
            <p className="text-sm font-bold text-slate-100">{object.altitude_km?.toFixed(1) || "--"} km</p>
          </div>
          <div>
            <span className="text-slate-400 text-[10px]">Orbital Velocity</span>
            <p className="text-sm font-bold text-slate-100">{object.velocity_km_s?.toFixed(2) || "--"} km/s</p>
          </div>
          <div>
            <span className="text-slate-400 text-[10px]">Latitude</span>
            <p className="text-sm font-bold text-slate-100">{object.latitude_deg?.toFixed(2) || "--"}°</p>
          </div>
          <div>
            <span className="text-slate-400 text-[10px]">Longitude</span>
            <p className="text-sm font-bold text-slate-100">{object.longitude_deg?.toFixed(2) || "--"}°</p>
          </div>
        </div>
      </div>

      {/* Classical Keplerian Elements */}
      {elem && (
        <div className="space-y-3 mb-4">
          <h3 className="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" /> Keplerian Orbital Elements
          </h3>
          <div className="space-y-1.5 bg-slate-900/60 p-3 rounded-lg border border-slate-800 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-400">Semi-Major Axis (a)</span>
              <span className="text-slate-200 font-bold">{elem.semi_major_axis_km.toLocaleString()} km</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Eccentricity (e)</span>
              <span className="text-slate-200 font-bold">{elem.eccentricity.toFixed(6)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Inclination (i)</span>
              <span className="text-slate-200 font-bold">{elem.inclination_deg.toFixed(2)}°</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">RAAN (Ω)</span>
              <span className="text-slate-200 font-bold">{elem.raan_deg.toFixed(2)}°</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Arg of Perigee (ω)</span>
              <span className="text-slate-200 font-bold">{elem.arg_perigee_deg.toFixed(2)}°</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Orbital Period</span>
              <span className="text-cyan-400 font-bold">{elem.period_minutes.toFixed(1)} min</span>
            </div>
          </div>
        </div>
      )}

      {/* Two-Line Element Set Display */}
      <div className="space-y-2 mb-4">
        <h3 className="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider">NORAD Two-Line Element (TLE)</h3>
        <div className="p-2.5 bg-slate-950 rounded border border-slate-800 text-[9px] text-slate-400 overflow-x-auto leading-relaxed select-all">
          <div>{object.line1}</div>
          <div>{object.line2}</div>
        </div>
      </div>

      {/* Action Button */}
      {onSelectForSimulation && (
        <button
          onClick={() => onSelectForSimulation(object)}
          className="mt-auto w-full py-2.5 px-4 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md shadow-cyan-600/30 transition-all"
        >
          <Shield className="w-4 h-4" /> Load Into Collision Simulator
        </button>
      )}
    </div>
  );
};
