import React, { useState, useEffect } from "react";
import { SatelliteItem, SystemEvent, SystemStatus } from "../../types/orbitra";
import { Search, Bell, ShieldCheck, User, AlertTriangle } from "lucide-react";

interface TopCommandBarProps {
  objects: SatelliteItem[];
  events: SystemEvent[];
  status: SystemStatus | null;
  alertCount: number;
  onSelectObject: (obj: SatelliteItem) => void;
  onOpenSettings: () => void;
}

export const TopCommandBar: React.FC<TopCommandBarProps> = ({
  objects,
  events,
  status,
  alertCount,
  onSelectObject,
  onOpenSettings,
}) => {
  const [query, setQuery] = useState("");
  const [showNotif, setShowNotif] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [utcClock, setUtcClock] = useState(new Date().toISOString().substring(11, 19));

  useEffect(() => {
    const t = setInterval(() => {
      setUtcClock(new Date().toISOString().substring(11, 19));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const searchMatches =
    query.trim().length > 0
      ? objects
          .filter(
            (o) =>
              o.name.toLowerCase().includes(query.toLowerCase()) ||
              String(o.norad_id).includes(query.trim())
          )
          .slice(0, 6)
      : [];

  const isLive = status?.data_source === "CELESTRAK_LIVE";

  return (
    <div className="h-12 px-5 bg-slate-950/90 border-b border-cyan-500/20 flex items-center justify-between gap-4 z-30 shrink-0 font-mono text-xs select-none">
      {/* Global Search */}
      <div className="relative w-80">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Global Search: NORAD ID or Object Name..."
          className="w-full bg-slate-900/90 border border-slate-800 focus:border-cyan-500/60 rounded-lg pl-8 pr-3 py-1.5 text-[11px] text-slate-100 placeholder-slate-500 focus:outline-none"
        />
        {searchMatches.length > 0 && (
          <div className="absolute left-0 right-0 top-9 glass-panel-glow rounded-lg border border-cyan-500/40 overflow-hidden z-50 shadow-2xl">
            {searchMatches.map((obj) => (
              <button
                key={obj.norad_id}
                onClick={() => {
                  onSelectObject(obj);
                  setQuery("");
                }}
                className="w-full px-3 py-2 text-left hover:bg-cyan-500/20 flex items-center justify-between border-b border-slate-800/70 last:border-none"
              >
                <div>
                  <div className="font-bold text-white text-[11px]">{obj.name}</div>
                  <div className="text-[10px] text-slate-400">
                    NORAD {obj.norad_id} · {obj.category}
                  </div>
                </div>
                <span className="text-[10px] text-cyan-400">{obj.altitude_km?.toFixed(0)} km</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Status & Controls */}
      <div className="flex items-center gap-3">
        {/* Honest Data Source Status Pill */}
        <button
          onClick={onOpenSettings}
          className={`px-2.5 py-1 rounded-md border text-[10px] font-bold flex items-center gap-1.5 ${
            isLive
              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
              : "bg-amber-500/15 border-amber-500/40 text-amber-300"
          }`}
          title="Click to manage data sources"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${isLive ? "bg-emerald-400" : "bg-amber-400"}`}
          />
          {status?.data_source || "LOADING"} · {utcClock} UTC
        </button>

        {/* Notification Centre */}
        <div className="relative">
          <button
            onClick={() => {
              setShowNotif(!showNotif);
              setShowProfile(false);
            }}
            className="relative p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:border-cyan-500/40 text-slate-300"
            title="Notification Centre"
          >
            <Bell className="w-4 h-4" />
            {alertCount > 0 && (
              <span className="absolute -top-1 -right-1 px-1 rounded-full bg-red-500 text-[9px] text-white font-bold">
                {alertCount}
              </span>
            )}
          </button>
          {showNotif && (
            <div className="absolute right-0 top-10 w-80 glass-panel-glow rounded-xl border border-cyan-500/30 p-3 z-50 shadow-2xl">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
                <span className="text-[11px] font-bold text-cyan-400">EVENT & ALERT FEED</span>
                <span className="text-[9px] text-slate-400">{events.length} events</span>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {events.length === 0 ? (
                  <p className="text-[10px] text-slate-500 py-2">No recent system events logged.</p>
                ) : (
                  events.slice(0, 8).map((ev) => (
                    <div key={ev.id} className="p-2 rounded bg-slate-900/80 border border-slate-800 text-[10px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-200">{ev.title}</span>
                        {ev.is_demo && (
                          <span className="px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[8px]">
                            DEMO
                          </span>
                        )}
                      </div>
                      <p className="text-slate-400 mt-0.5">{ev.details}</p>
                      <span className="text-[9px] text-slate-500">{ev.timestamp.substring(11, 19)} UTC</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile / Simulation Mode Menu */}
        <div className="relative">
          <button
            onClick={() => {
              setShowProfile(!showProfile);
              setShowNotif(false);
            }}
            className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-cyan-500/40 text-slate-300"
          >
            <User className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[11px] hidden sm:inline">FD-OPERATOR</span>
          </button>
          {showProfile && (
            <div className="absolute right-0 top-10 w-72 glass-panel-glow rounded-xl border border-cyan-500/30 p-3 z-50 shadow-2xl space-y-2 text-[11px]">
              <div className="flex items-center gap-2 text-cyan-300 font-bold">
                <ShieldCheck className="w-4 h-4" /> Flight Dynamics Research Console
              </div>
              <p className="text-[10px] text-amber-300/90 bg-amber-950/40 border border-amber-500/30 p-2 rounded flex gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                Research & educational simulation only. Outputs are not certified flight commands.
              </p>
              <button
                onClick={() => {
                  setShowProfile(false);
                  onOpenSettings();
                }}
                className="w-full py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold"
              >
                Scientific Assumptions & Data Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
