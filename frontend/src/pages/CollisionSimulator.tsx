import React, { useEffect, useState } from "react";
import { ConjunctionAlert, SatelliteItem } from "../types/orbitra";
import { CameraMode, Globe3D } from "../components/globe/Globe3D";
import { fetchOrbitPath, screenConjunctionPair } from "../services/api";
import {
  Play,
  Pause,
  RotateCcw,
  AlertTriangle,
  Crosshair,
  Video,
  CheckCircle2,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

interface CollisionSimulatorProps {
  objects: SatelliteItem[];
  alerts: ConjunctionAlert[];
  initialAlert?: ConjunctionAlert | null;
  onNavigateToAvoidance: (alert: ConjunctionAlert) => void;
}

export const CollisionSimulator: React.FC<CollisionSimulatorProps> = ({
  objects,
  alerts,
  initialAlert,
  onNavigateToAvoidance,
}) => {
  const satellites = objects.filter((o) => o.category !== "DEBRIS");
  const debrisList = objects.filter((o) => o.category === "DEBRIS");

  const [satId, setSatId] = useState<number>(
    initialAlert?.satellite_id ?? satellites[0]?.norad_id ?? 25544
  );
  const [debId, setDebId] = useState<number>(
    initialAlert?.debris_id ?? debrisList[0]?.norad_id ?? 43013
  );
  const [windowHours, setWindowHours] = useState<number>(36);

  const [simData, setSimData] = useState<ConjunctionAlert | null>(initialAlert ?? null);
  const [satTrajectory, setSatTrajectory] = useState<Array<[number, number, number]>>([]);
  const [debTrajectory, setDebTrajectory] = useState<Array<[number, number, number]>>([]);
  const [frameIdx, setFrameIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [cameraMode, setCameraMode] = useState<CameraMode>("free");
  const [loading, setLoading] = useState<boolean>(false);

  const runSimulation = async (targetSatId = satId, targetDebId = debId, winH = windowHours) => {
    setLoading(true);
    setIsPlaying(false);
    try {
      const [enc, sPath, dPath] = await Promise.all([
        screenConjunctionPair(targetSatId, targetDebId, winH, undefined, null, true),
        fetchOrbitPath(targetSatId, 96),
        fetchOrbitPath(targetDebId, 96),
      ]);
      setSimData(enc);
      setSatTrajectory(sPath.trajectory.map((p) => p.r));
      setDebTrajectory(dPath.trajectory.map((p) => p.r));
      const tl = enc.encounter_timeline || [];
      setFrameIdx(tl.length > 0 ? Math.floor(tl.length / 4) : 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialAlert) {
      setSatId(initialAlert.satellite_id);
      setDebId(initialAlert.debris_id);
      runSimulation(initialAlert.satellite_id, initialAlert.debris_id, windowHours);
    } else if (satId && debId) {
      runSimulation(satId, debId, windowHours);
    }
  }, [initialAlert]);

  const timeline = simData?.encounter_timeline || [];

  useEffect(() => {
  if (!isPlaying || timeline.length === 0) return;

  const interval = setInterval(() => {
    setFrameIdx((prev) => {
      const next = prev + 1;

      if (next >= timeline.length - 1) {
        setIsPlaying(false);
        return timeline.length - 1;
      }

      return next;
    });
  }, 120 / playbackSpeed);

  return () => clearInterval(interval);
}, [isPlaying, playbackSpeed, timeline.length]);

  const currentFrame = timeline[frameIdx] || null;
  const currentSepKm = currentFrame?.separation_km ?? simData?.miss_distance_km ?? 0;
  const isCloseWarning = currentSepKm < 25.0;
  const isImpact = simData?.physical_intersection && Math.abs(currentFrame?.t_rel_sec ?? 999) < 25;

  const tcaIdx = timeline.reduce(
    (best, pt, i) => (Math.abs(pt.t_rel_sec) < Math.abs(timeline[best].t_rel_sec) ? i : best),
    0
  );

  return (
    <div className="relative w-full h-full flex flex-col font-mono select-none overflow-hidden">
      {/* Header Controls */}
      <header className="px-5 py-3 glass-panel border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-3 z-10 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-red-500/20 border border-red-500/40 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4 text-red-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white tracking-wider">COLLISION ENCOUNTER SIMULATOR</h2>
            <p className="text-[10px] text-slate-400">
              REAL SGP4 RELATIVE-MOTION ENCOUNTER PLAYBACK
            </p>
          </div>
        </div>

        {/* Pair & Window Picker */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={satId}
            onChange={(e) => setSatId(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300 text-[11px]"
          >
            {satellites.map((s) => (
              <option key={s.norad_id} value={s.norad_id}>
                Sat: {s.name}
              </option>
            ))}
          </select>
          <select
            value={debId}
            onChange={(e) => setDebId(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-orange-300 text-[11px]"
          >
            {debrisList.map((d) => (
              <option key={d.norad_id} value={d.norad_id}>
                Debris: {d.name}
              </option>
            ))}
          </select>
          <select
            value={windowHours}
            onChange={(e) => setWindowHours(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px]"
          >
            <option value={12}>12h Window</option>
            <option value={24}>24h Window</option>
            <option value={36}>36h Window</option>
            <option value={48}>48h Window</option>
          </select>
          <button
            onClick={() => runSimulation(satId, debId, windowHours)}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-[11px]"
          >
            {loading ? "Propagating..." : "Run Encounter"}
          </button>
          {simData && simData.status !== "CLEAR" && (
            <button
              onClick={() => onNavigateToAvoidance(simData)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px]"
            >
              Avoidance Planner →
            </button>
          )}
        </div>
      </header>

      {/* 3D Simulation Arena */}
      <div className="relative flex-1 w-full h-full">
        <Globe3D
          objects={objects}
          selectedObject={objects.find((o) => o.norad_id === satId) || null}
          onSelectObject={() => {}}
          highlightTrajectory={satTrajectory}
          debrisTrajectory={debTrajectory}
          dynamicSatPos={currentFrame?.sat_pos || simData?.satellite_position || null}
          dynamicDebPos={currentFrame?.deb_pos || simData?.debris_position || null}
          tcaPoint={simData?.satellite_position || null}
          cameraMode={cameraMode}
        />

        {/* Camera Mode Toolbar */}
        <div className="absolute top-4 left-44 z-10 glass-panel px-2.5 py-1.5 rounded-lg border border-cyan-500/20 flex flex-wrap items-center gap-1.5 text-[10px]">
          <Video className="w-3.5 h-3.5 text-cyan-400 mr-1" />
          {(
            [
              { id: "free", label: "Free Orbit" },
              { id: "follow_sat", label: "Follow Satellite" },
              { id: "follow_deb", label: "Follow Debris" },
              { id: "top_down", label: "Top-Down" },
              { id: "relative_view", label: "Relative Midpoint" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => setCameraMode(m.id)}
              className={`px-2 py-1 rounded font-semibold ${
                cameraMode === m.id
                  ? "bg-cyan-500/30 text-cyan-200 border border-cyan-400/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Approach Warning Banner */}
        {simData && simData.status !== "CLEAR" && isCloseWarning && (
          <div
            className={`absolute top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-lg border font-bold text-xs flex items-center gap-2 shadow-xl ${
              isImpact
                ? "bg-red-950/90 border-red-400 text-red-200 animate-pulse"
                : "bg-amber-950/90 border-amber-400/60 text-amber-200"
            }`}
          >
            <AlertTriangle className="w-4 h-4 text-red-400" />
            {isImpact
              ? "HARD-BODY COLLISION RADIUS INTERSECTION DETECTED IN MODEL!"
              : `PROXIMITY WARNING: SEPARATION ${currentSepKm.toFixed(2)} KM (${simData.risk_level})`}
          </div>
        )}

        {/* Right HUD: Encounter State + Separation Chart */}
        {simData && (
          <div className="absolute top-4 right-4 w-84 glass-panel-glow p-4 rounded-xl border border-red-500/30 z-10 text-xs space-y-3">
            {simData.status === "CLEAR" ? (
              <div className="text-emerald-400 flex items-center gap-2 text-xs">
                <CheckCircle2 className="w-4 h-4" />
                <span>{simData.message}</span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between pb-2 border-b border-red-500/20">
                  <span className="text-[11px] font-bold text-red-400 flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5" /> ENCOUNTER TELEMETRY
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-red-500/20 text-red-300 border border-red-500/40">
                    {simData.risk_level}
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-slate-400">TCA Epoch:</span>
                    <span className="text-white font-bold">{simData.tca.substring(11, 19)} UTC</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">TCA Miss Distance:</span>
                    <span className="text-red-400 font-bold">
                      {simData.miss_distance_km} km ({simData.miss_distance_m} m)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Relative Velocity:</span>
                    <span className="text-slate-100 font-bold">{simData.relative_speed_km_s} km/s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Collision Radius Model:</span>
                    <span className="text-slate-300">
                      {simData.combined_radius_m ?? 5.5} m (
                      {simData.physical_intersection ? "INTERSECTS" : "NO PHYSICAL HIT"})
                    </span>
                  </div>
                </div>

                {timeline.length > 0 && (
                  <div className="pt-2 border-t border-slate-800">
                    <span className="text-[10px] text-cyan-400 font-bold block mb-1">
                      SEPARATION VS TIME AROUND TCA (KM)
                    </span>
                    <div className="h-28 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={timeline} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                          <XAxis
                            dataKey="t_rel_sec"
                            tick={{ fill: "#94a3b8", fontSize: 8 }}
                            tickFormatter={(v) => `${Math.round(v / 60)}m`}
                          />
                          <YAxis tick={{ fill: "#94a3b8", fontSize: 8 }} />
                          <Tooltip
                            contentStyle={{ backgroundColor: "#0f172a", borderColor: "#ef4444", fontSize: 10 }}
                          />
                          <Area
                            type="monotone"
                            dataKey="separation_km"
                            stroke="#ef4444"
                            fill="#ef4444"
                            fillOpacity={0.2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Bottom Encounter Scrubber */}
        {timeline.length > 0 && (
          <div className="absolute bottom-4 left-4 right-4 glass-panel p-4 rounded-xl border border-cyan-500/30 z-10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between text-xs gap-2">
              <div>
                <span className="text-slate-400">OFFSET FROM TCA: </span>
                <strong className="text-cyan-300">
                  {currentFrame
                    ? `${currentFrame.t_rel_sec >= 0 ? "+" : ""}${(currentFrame.t_rel_sec / 60).toFixed(1)} min (${currentFrame.t_rel_sec}s)`
                    : "--"}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">SEPARATION: </span>
                <strong className={isCloseWarning ? "text-red-400" : "text-emerald-400"}>
                  {currentSepKm.toFixed(3)} km
                </strong>
                <span className="text-slate-500 ml-3">
                  REL-V: {currentFrame?.relative_speed_km_s ?? simData?.relative_speed_km_s} km/s
                </span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={timeline.length - 1}
              step={1}
              value={frameIdx}
              onChange={(e) => {
                setIsPlaying(false);
                setFrameIdx(Number(e.target.value));
              }}
              className="w-full accent-cyan-400 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIdx(0);
                  }}
                  className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="px-4 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs flex items-center gap-1.5"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? "PAUSE" : "PLAY ENCOUNTER"}
                </button>
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIdx(tcaIdx);
                  }}
                  className="px-3 py-1.5 rounded bg-red-600/25 hover:bg-red-600/40 text-red-300 border border-red-500/40 text-xs font-semibold"
                >
                  Jump to TCA
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400">SPEED:</span>
                {[1, 2, 4].map((spd) => (
                  <button
                    key={spd}
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`px-2 py-1 rounded text-[11px] font-bold ${
                      playbackSpeed === spd
                        ? "bg-cyan-500/30 text-cyan-300 border border-cyan-400/40"
                        : "bg-slate-900 text-slate-500"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
