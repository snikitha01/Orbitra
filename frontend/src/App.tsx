import { useEffect, useState } from "react";
import {
  AvoidancePlanResponse,
  ConjunctionAlert,
  RiskThresholds,
  SatelliteItem,
  SystemEvent,
  SystemStatus,
} from "./types/orbitra";
import {
  fetchActiveAlerts,
  fetchCatalogObjects,
  fetchSystemEvents,
  fetchSystemStatus,
} from "./services/api";
import { Sidebar, NavTab } from "./components/layout/Sidebar";
import { TopCommandBar } from "./components/layout/TopCommandBar";
import { MissionControl } from "./pages/MissionControl";
import { OrbitalExplorer } from "./pages/OrbitalExplorer";
import { SatelliteRegistry } from "./pages/SatelliteRegistry";
import { DebrisIntelligence } from "./pages/DebrisIntelligence";
import { ConjunctionMonitor } from "./pages/ConjunctionMonitor";
import { CollisionSimulator } from "./pages/CollisionSimulator";
import { AvoidancePlanner } from "./pages/AvoidancePlanner";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { SettingsPage } from "./pages/SettingsPage";

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("mission_control");
  const [objects, setObjects] = useState<SatelliteItem[]>([]);
  const [alerts, setAlerts] = useState<ConjunctionAlert[]>([]);
  const [events, setEvents] = useState<SystemEvent[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [selectedObject, setSelectedObject] = useState<SatelliteItem | null>(null);
  const [activeConjunctionAlert, setActiveConjunctionAlert] = useState<ConjunctionAlert | null>(null);
  const [thresholds, setThresholds] = useState<RiskThresholds>({
    critical_km: 1.0,
    high_km: 5.0,
    moderate_km: 25.0,
  });
  const [assumedSigmaKm, setAssumedSigmaKm] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async (th = thresholds, sig = assumedSigmaKm) => {
    try {
      const [objs, alrts, st, evs] = await Promise.all([
        fetchCatalogObjects(),
        fetchActiveAlerts(th, sig),
        fetchSystemStatus(),
        fetchSystemEvents(),
      ]);
      setObjects(objs);
      setAlerts(alrts);
      setStatus(st);
      setEvents(evs);
      if (alrts.length > 0 && !activeConjunctionAlert) {
        setActiveConjunctionAlert(alrts[0]);
      }
    } catch (err) {
      console.error("Data load error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(thresholds, assumedSigmaKm);
  }, [thresholds, assumedSigmaKm]);

  const handleNavigateToConjunction = (alert: ConjunctionAlert) => {
    setActiveConjunctionAlert(alert);
    setActiveTab("collision_simulator");
  };

  const handleNavigateToAvoidance = (alert: ConjunctionAlert) => {
    setActiveConjunctionAlert(alert);
    setActiveTab("avoidance_planner");
  };

  const handleGenerateReport = (_plan: AvoidancePlanResponse) => {
    setActiveTab("analytics");
  };

  if (loading) {
    return (
      <div className="w-screen h-screen bg-[#030712] flex flex-col items-center justify-center font-mono text-cyan-400 select-none">
        <div className="w-16 h-16 rounded-2xl bg-cyan-500/10 border border-cyan-400/40 flex items-center justify-center mb-4">
          <div className="w-8 h-8 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
        </div>
        <h1 className="text-xl font-bold tracking-widest">ORBITRA</h1>
        <p className="text-xs text-slate-400 mt-1">INITIALIZING ASTRODYNAMICS COMMAND CENTER...</p>
      </div>
    );
  }

  return (
    <div className="w-screen h-screen flex bg-[#030712] text-slate-100 overflow-hidden font-mono">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        alertCount={alerts.length}
        dataSourceMode={status?.data_source || "BUNDLED_SAMPLE"}
      />

      <div className="flex-1 h-screen flex flex-col overflow-hidden">
        <TopCommandBar
          objects={objects}
          events={events}
          status={status}
          alertCount={alerts.length}
          onSelectObject={(obj) => {
            setSelectedObject(obj);
            if (activeTab !== "orbital_explorer") setActiveTab("mission_control");
          }}
          onOpenSettings={() => setActiveTab("settings")}
        />

        <main className="flex-1 relative overflow-hidden flex flex-col">
          {activeTab === "mission_control" && (
            <MissionControl
              objects={objects}
              alerts={alerts}
              events={events}
              status={status}
              selectedObject={selectedObject}
              onSelectObject={setSelectedObject}
              onNavigateToConjunction={handleNavigateToConjunction}
              onNavigateToAvoidance={handleNavigateToAvoidance}
              onRefreshData={() => loadAll()}
            />
          )}

          {activeTab === "orbital_explorer" && (
            <OrbitalExplorer
              initialObjects={objects}
              selectedObject={selectedObject}
              onSelectObject={setSelectedObject}
            />
          )}

          {activeTab === "satellite_registry" && (
            <SatelliteRegistry
              objects={objects}
              onSelectObject={(obj) => {
                setSelectedObject(obj);
                setActiveTab("mission_control");
              }}
              defaultFilter="SATELLITE"
              title="ACTIVE SATELLITE REGISTRY"
            />
          )}

          {activeTab === "debris_intelligence" && (
            <DebrisIntelligence
              objects={objects}
              onSelectObject={(obj) => {
                setSelectedObject(obj);
                setActiveTab("mission_control");
              }}
            />
          )}

          {activeTab === "conjunction_monitor" && (
            <ConjunctionMonitor
              objects={objects}
              alerts={alerts}
              thresholds={thresholds}
              onChangeThresholds={setThresholds}
              assumedSigmaKm={assumedSigmaKm}
              onChangeAssumedSigmaKm={setAssumedSigmaKm}
              onSimulateAlert={handleNavigateToConjunction}
              onPlanAvoidance={handleNavigateToAvoidance}
            />
          )}

          {activeTab === "collision_simulator" && (
            <CollisionSimulator
              objects={objects}
              alerts={alerts}
              initialAlert={activeConjunctionAlert}
              onNavigateToAvoidance={handleNavigateToAvoidance}
            />
          )}

          {activeTab === "avoidance_planner" && (
            <AvoidancePlanner
              objects={objects}
              alerts={alerts}
              targetAlert={activeConjunctionAlert}
              onGenerateReport={handleGenerateReport}
            />
          )}

          {activeTab === "analytics" && (
            <AnalyticsPage
              objects={objects}
              alerts={alerts}
              initialReportTarget={activeConjunctionAlert}
            />
          )}

          {activeTab === "settings" && (
            <SettingsPage
              status={status}
              thresholds={thresholds}
              onChangeThresholds={setThresholds}
              onCatalogUpdated={() => loadAll()}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
