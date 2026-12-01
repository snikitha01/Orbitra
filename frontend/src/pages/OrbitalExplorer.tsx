import React, { useEffect, useState } from "react";
import { SatelliteItem } from "../types/orbitra";
import { Globe3D } from "../components/globe/Globe3D";
import { ObjectDetailPanel } from "../components/panels/ObjectDetailPanel";
import { compareTwoObjects, fetchCatalogObjects, fetchOrbitPath } from "../services/api";
import { Clock, Play, Pause, RotateCcw, GitCompare, Globe } from "lucide-react";

interface OrbitalExplorerProps {
  initialObjects: SatelliteItem[];
  selectedObject: SatelliteItem | null;
  onSelectObject: (obj: SatelliteItem | null) => void;
}

export const OrbitalExplorer: React.FC<OrbitalExplorerProps> = ({
  initialObjects,
  selectedObject,
  onSelectObject,
}) => {
  const [objects, setObjects] = useState<SatelliteItem[]>(initialObjects);
  const [offsetHours, setOffsetHours] = useState<number>(0);
  const [customHoursInput, setCustomHoursInput] = useState<string>("0");
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(100);

  const [primaryId, setPrimaryId] = useState<number>(initialObjects[0]?.norad_id ?? 25544);
  const [compareId, setCompareId] = useState<number>(
    initialObjects.find((o) => o.category === "DEBRIS")?.norad_id ?? 43013
  );
  const [primaryTrail, setPrimaryTrail] = useState<Array<[number, number, number]>>([]);
  const [compareTrail, setCompareTrail] = useState<Array<[number, number, number]>>([]);
  const [comparisonStats, setComparisonStats] = useState<any>(null);

  // Propagate catalog when offsetHours changes (throttled smoothly)
  useEffect(() => {
    let active = true;
    fetchCatalogObjects("ALL", undefined, offsetHours)
      .then((data) => {
        if (active) setObjects(data);
      })
      .catch(console.error);

    if (primaryId && compareId && primaryId !== compareId) {
      compareTwoObjects(primaryId, compareId, offsetHours)
        .then((res) => {
          if (active) setComparisonStats(res);
        })
        .catch(console.error);
    }
    return () => {
      active = false;
    };
  }, [offsetHours, primaryId, compareId]);

  // Fetch full orbital trajectory trails
  useEffect(() => {
    if (primaryId) {
      fetchOrbitPath(primaryId, 96, offsetHours)
        .then((res) => setPrimaryTrail(res.trajectory.map((p) => p.r)))
        .catch(console.error);
    }
    if (compareId) {
      fetchOrbitPath(compareId, 96, offsetHours)
        .then((res) => setCompareTrail(res.trajectory.map((p) => p.r)))
        .catch(console.error);
    }
  }, [primaryId, compareId]);

  // Playback timer advancing timeline scrubber
useEffect(() => {
  if (!isPlaying) return;

  const timer = setInterval(() => {
    setOffsetHours((prev) => {
      const next = prev + speedMultiplier / 3600;

      if (next >= 48) {
        setIsPlaying(false);
        return 48;
      }

      return Number(next.toFixed(6));
    });
  }, 1000);

  return () => clearInterval(timer);
}, [isPlaying, speedMultiplier]);

  const primaryObj = objects.find((o) => o.norad_id === primaryId) || selectedObject;
  const compareObj = objects.find((o) => o.norad_id === compareId);

  return (
    <div className="relative w-full h-full flex flex-col font-mono select-none overflow-hidden">
      {/* Header */}
      <header className="px-5 py-3 glass-panel border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-3 z-10 shrink-0">
        <div className="flex items-center gap-2.5">
          <Globe className="w-5 h-5 text-cyan-400" />
          <div>
            <h2 className="text-sm font-bold text-white tracking-wider">ORBITAL EXPLORER & TIME PROPAGATOR</h2>
            <p className="text-[10px] text-slate-400">
              SGP4 FUTURE EPOCH SCRUBBER · DUAL-TRAJECTORY COMPARISON
            </p>
          </div>
        </div>

        {/* Dual-Object Comparison Selectors */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800">
            <span className="text-[10px] text-cyan-400 font-bold">PRIMARY:</span>
            <select
              value={primaryId}
              onChange={(e) => setPrimaryId(Number(e.target.value))}
              className="bg-transparent text-slate-200 focus:outline-none text-[11px]"
            >
              {objects.map((o) => (
                <option key={o.norad_id} value={o.norad_id} className="bg-slate-900">
                  {o.name} ({o.norad_id})
                </option>
              ))}
            </select>
          </div>

          <GitCompare className="w-4 h-4 text-slate-500" />

          <div className="flex items-center gap-1.5 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-slate-800">
            <span className="text-[10px] text-orange-400 font-bold">COMPARE:</span>
            <select
              value={compareId}
              onChange={(e) => setCompareId(Number(e.target.value))}
              className="bg-transparent text-slate-200 focus:outline-none text-[11px]"
            >
              {objects.map((o) => (
                <option key={o.norad_id} value={o.norad_id} className="bg-slate-900">
                  {o.name} ({o.norad_id})
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {/* Main 3D Arena */}
      <div className="relative flex-1 w-full h-full">
        <Globe3D
          objects={objects}
          selectedObject={primaryObj || null}
          secondarySelectedId={compareId}
          onSelectObject={(o) => {
            setPrimaryId(o.norad_id);
            onSelectObject(o);
          }}
          highlightTrajectory={primaryTrail}
          debrisTrajectory={compareTrail}
          dynamicSatPos={primaryObj?.position_teme || null}
          dynamicDebPos={compareObj?.position_teme || null}
        />

        {selectedObject && (
          <ObjectDetailPanel
            object={objects.find((o) => o.norad_id === selectedObject.norad_id) || selectedObject}
            onClose={() => onSelectObject(null)}
          />
        )}

        {/* Left Side Dual-Object Orbital Comparison Telemetry Card */}
        {comparisonStats && (
          <div className="absolute top-4 right-4 w-80 glass-panel-glow p-3.5 rounded-xl border border-cyan-500/30 z-10 text-[11px] space-y-2">
            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span className="font-bold text-cyan-400">DUAL-ORBIT COMPARISON</span>
              <span className="text-[9px] text-slate-400">T + {offsetHours.toFixed(2)}h</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Instantaneous Separation:</span>
              <span className="font-bold text-amber-300">
                {comparisonStats.instantaneous_separation_km?.toLocaleString()} km
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80 text-[10px]">
              <div>
                <div className="text-cyan-300 font-bold truncate">{comparisonStats.object_a.name}</div>
                <div className="text-slate-400">Alt: {comparisonStats.object_a.altitude_km} km</div>
                <div className="text-slate-400">Vel: {comparisonStats.object_a.velocity_km_s} km/s</div>
                <div className="text-slate-400">
                  Inc: {comparisonStats.object_a.orbital_elements?.inclination_deg}°
                </div>
                <div className="text-slate-400">
                  Period: {comparisonStats.object_a.orbital_elements?.period_minutes} m
                </div>
              </div>
              <div>
                <div className="text-orange-300 font-bold truncate">{comparisonStats.object_b.name}</div>
                <div className="text-slate-400">Alt: {comparisonStats.object_b.altitude_km} km</div>
                <div className="text-slate-400">Vel: {comparisonStats.object_b.velocity_km_s} km/s</div>
                <div className="text-slate-400">
                  Inc: {comparisonStats.object_b.orbital_elements?.inclination_deg}°
                </div>
                <div className="text-slate-400">
                  Period: {comparisonStats.object_b.orbital_elements?.period_minutes} m
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Time Controls & Timeline Scrubber */}
        <div className="absolute bottom-4 left-4 right-4 glass-panel p-4 rounded-xl border border-cyan-500/30 z-10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span className="text-slate-400">PROPAGATION HORIZON:</span>
              <span className="text-cyan-300 font-bold">
                {offsetHours === 0 ? "CURRENT UTC" : `+${offsetHours.toFixed(2)} HOURS`}
              </span>
            </div>

            {/* Preset Horizon Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[0, 1, 6, 12, 24, 48].map((hr) => (
                <button
                  key={hr}
                  onClick={() => {
                    setIsPlaying(false);
                    setOffsetHours(hr);
                    setCustomHoursInput(String(hr));
                  }}
                  className={`px-2.5 py-1 rounded text-[10px] font-bold ${
                    Math.abs(offsetHours - hr) < 0.05
                      ? "bg-cyan-500/30 text-cyan-300 border border-cyan-400/50"
                      : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                  }`}
                >
                  {hr === 0 ? "Current" : `+${hr}h`}
                </button>
              ))}
              <div className="flex items-center gap-1 ml-2">
                <input
                  type="number"
                  step="0.5"
                  min="-24"
                  max="168"
                  value={customHoursInput}
                  onChange={(e) => setCustomHoursInput(e.target.value)}
                  className="w-16 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[10px] text-white"
                />
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setOffsetHours(Number(customHoursInput) || 0);
                  }}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-cyan-300"
                >
                  Set h
                </button>
              </div>
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={48}
            step={0.1}
            value={offsetHours}
            onChange={(e) => {
              setIsPlaying(false);
              setOffsetHours(Number(e.target.value));
            }}
            className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setIsPlaying(false);
                  setOffsetHours(0);
                }}
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                title="Reset to Current UTC"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="px-4 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? "PAUSE" : "ANIMATE ORBITS"}
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <span className="text-slate-400">SPEED:</span>
              {[1, 10, 100, 1000].map((spd) => (
                <button
                  key={spd}
                  onClick={() => setSpeedMultiplier(spd)}
                  className={`px-2 py-1 rounded font-bold ${
                    speedMultiplier === spd
                      ? "bg-cyan-500/30 text-cyan-300 border border-cyan-400/40"
                      : "bg-slate-900 text-slate-500 hover:text-slate-200"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
