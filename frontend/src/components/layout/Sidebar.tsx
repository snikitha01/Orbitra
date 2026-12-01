import React from "react";
import {
  ShieldAlert,
  Globe,
  Database,
  Radio,
  Cpu,
  BarChart3,
  Settings as SettingsIcon,
  Compass,
  AlertTriangle,
} from "lucide-react";

export type NavTab =
  | "mission_control"
  | "orbital_explorer"
  | "satellite_registry"
  | "debris_intelligence"
  | "conjunction_monitor"
  | "collision_simulator"
  | "avoidance_planner"
  | "analytics"
  | "settings";

interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  alertCount: number;
  dataSourceMode: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  alertCount,
  dataSourceMode,
}) => {
  const navItems = [
    { id: "mission_control", label: "Mission Control", icon: Radio },
    { id: "orbital_explorer", label: "Orbital Explorer", icon: Globe },
    { id: "satellite_registry", label: "Satellite Registry", icon: Database },
    { id: "debris_intelligence", label: "Debris Intelligence", icon: Compass },
    {
      id: "conjunction_monitor",
      label: "Conjunction Monitor",
      icon: ShieldAlert,
      badge: alertCount > 0 ? alertCount : undefined,
    },
    { id: "collision_simulator", label: "Collision Simulator", icon: AlertTriangle },
    { id: "avoidance_planner", label: "Avoidance Planner", icon: Cpu },
    { id: "analytics", label: "Analytics & Reports", icon: BarChart3 },
    { id: "settings", label: "Settings", icon: SettingsIcon },
  ];

  const isLive = dataSourceMode === "CELESTRAK_LIVE";

  return (
    <aside className="w-60 glass-panel flex flex-col h-screen border-r border-cyan-500/20 select-none z-20 shrink-0">
      {/* Brand Header */}
      <div className="p-4 border-b border-cyan-500/20 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-cyan-600 via-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/30">
          <Radio className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="text-lg font-bold tracking-wider text-cyan-400 font-mono leading-tight">
            ORBITRA
          </h1>
          <p className="text-[9px] tracking-widest text-slate-400 uppercase">
            ORBITAL DEFENSE SIM
          </p>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as NavTab)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-mono transition-all ${
                isActive
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 shadow-sm shadow-cyan-500/20 font-semibold"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon className={`w-4 h-4 ${isActive ? "text-cyan-400" : "text-slate-500"}`} />
                <span>{item.label}</span>
              </div>
              {item.badge && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/40">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Honest Telemetry Status */}
      <div className="p-3.5 border-t border-cyan-500/20 bg-slate-950/70 text-[10px] font-mono space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">CATALOG MODE</span>
          <span className={`font-bold ${isLive ? "text-emerald-400" : "text-amber-300"}`}>
            {isLive ? "LIVE GP" : "SAMPLE/CACHE"}
          </span>
        </div>
        <div className="text-slate-500 truncate">SOURCE: {dataSourceMode}</div>
        <div className="text-[9px] text-slate-500 pt-1 border-t border-slate-800/80">
          Educational & Research Sim Only
        </div>
      </div>
    </aside>
  );
};
