import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { SatelliteItem } from "../../types/orbitra";

export type CameraMode = "free" | "follow_sat" | "follow_deb" | "top_down" | "relative_view";

interface Globe3DProps {
  objects: SatelliteItem[];
  selectedObject: SatelliteItem | null;
  onSelectObject: (obj: SatelliteItem) => void;
  showOperational?: boolean;
  showDefunct?: boolean;
  showDebris?: boolean;
  showOrbits?: boolean;
  highlightTrajectory?: Array<[number, number, number]>; // Red: original/target trajectory
  debrisTrajectory?: Array<[number, number, number]>;    // Orange: intruder debris trajectory
  avoidanceTrajectory?: Array<[number, number, number]>; // Emerald: post-maneuver avoidance trajectory
  dynamicSatPos?: [number, number, number] | null;
  dynamicDebPos?: [number, number, number] | null;
  burnPoint?: [number, number, number] | null;
  tcaPoint?: [number, number, number] | null;
  cameraMode?: CameraMode;
  secondarySelectedId?: number | null;
}

const EARTH_SCALE = 5.0 / 6378.137;

function toThreeVec(pos: [number, number, number]): THREE.Vector3 {
  return new THREE.Vector3(pos[0] * EARTH_SCALE, pos[2] * EARTH_SCALE, -pos[1] * EARTH_SCALE);
}

export const Globe3D: React.FC<Globe3DProps> = ({
  objects,
  selectedObject,
  onSelectObject,
  showOperational = true,
  showDefunct = true,
  showDebris = true,
  showOrbits = true,
  highlightTrajectory,
  debrisTrajectory,
  avoidanceTrajectory,
  dynamicSatPos,
  dynamicDebPos,
  burnPoint,
  tcaPoint,
  cameraMode = "free",
  secondarySelectedId = null,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const earthMeshRef = useRef<THREE.Mesh | null>(null);
  const satMarkersRef = useRef<THREE.Group | null>(null);
  const orbitLinesRef = useRef<THREE.Group | null>(null);
  const overlayGroupRef = useRef<THREE.Group | null>(null);
  const sphericalRef = useRef({ radius: 22, theta: Math.PI / 4, phi: Math.PI / 2.6 });
  const targetRef = useRef(new THREE.Vector3(0, 0, 0));
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const dynamicSatRef = useRef<[number, number, number] | null>(dynamicSatPos ?? null);
  const dynamicDebRef = useRef<[number, number, number] | null>(dynamicDebPos ?? null);

  const [hoveredObj, setHoveredObj] = useState<{ obj: SatelliteItem; x: number; y: number } | null>(
    null
  );

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    dynamicSatRef.current = dynamicSatPos ?? null;
  }, [dynamicSatPos]);

  useEffect(() => {
    dynamicDebRef.current = dynamicDebPos ?? null;
  }, [dynamicDebPos]);

  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x02050e);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Cinematic Earth lighting
    scene.add(new THREE.AmbientLight(0x64748b, 0.75));
    const sunLight = new THREE.DirectionalLight(0xfff4df, 3.0);
    sunLight.position.set(35, 20, 30);
    scene.add(sunLight);
    const rimLight = new THREE.DirectionalLight(0x0ea5e9, 1.4);
    rimLight.position.set(-25, 5, -30);
    scene.add(rimLight);
    const fillLight = new THREE.DirectionalLight(0x1d4ed8, 0.45);
    fillLight.position.set(0, -20, 25);
    scene.add(fillLight);

    // Procedural Day Earth + Night City Lights Canvas Textures
    const dayCanvas = document.createElement("canvas");
    dayCanvas.width = 2048;
    dayCanvas.height = 1024;
    const dctx = dayCanvas.getContext("2d");

    const nightCanvas = document.createElement("canvas");
    nightCanvas.width = 2048;
    nightCanvas.height = 1024;
    const nctx = nightCanvas.getContext("2d");

    if (dctx && nctx) {
      const oceanGrad = dctx.createLinearGradient(0, 0, 0, 1024);
      oceanGrad.addColorStop(0, "#071a33");
      oceanGrad.addColorStop(0.5, "#0b284d");
      oceanGrad.addColorStop(1, "#051326");
      dctx.fillStyle = oceanGrad;
      dctx.fillRect(0, 0, 2048, 1024);

      nctx.fillStyle = "#000000";
      nctx.fillRect(0, 0, 2048, 1024);

      // Detailed multi-lobe continental polygons for realistic world map feel
      const landmasses: Array<Array<[number, number]>> = [
        // North America
        [[280, 180], [440, 160], [570, 210], [620, 290], [540, 360], [470, 410], [450, 470], [390, 420], [320, 330], [250, 240]],
        // South America
        [[560, 510], [650, 530], [710, 620], [680, 740], [620, 860], [570, 840], [550, 690], [530, 580]],
        // Europe
        [[960, 190], [1120, 175], [1180, 235], [1150, 310], [1030, 340], [950, 310], [930, 245]],
        // Africa
        [[950, 375], [1090, 370], [1210, 450], [1200, 590], [1120, 740], [1040, 730], [990, 560], [920, 460]],
        // Asia
        [[1150, 160], [1520, 150], [1720, 210], [1760, 330], [1620, 430], [1460, 470], [1310, 430], [1190, 340]],
        // Australia
        [[1540, 620], [1700, 610], [1750, 720], [1680, 790], [1550, 760]],
        // Greenland
        [[690, 90], [790, 85], [810, 165], [710, 180]],
      ];

      dctx.fillStyle = "#1a365d";
      dctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      dctx.lineWidth = 2;

      for (const poly of landmasses) {
        dctx.beginPath();
        poly.forEach(([x, y], i) => (i === 0 ? dctx.moveTo(x, y) : dctx.lineTo(x, y)));
        dctx.closePath();
        dctx.fill();
        dctx.stroke();

        // City light clusters on landmasses
        nctx.fillStyle = "rgba(251, 191, 36, 0.65)";
        const minX = Math.min(...poly.map((p) => p[0]));
        const maxX = Math.max(...poly.map((p) => p[0]));
        const minY = Math.min(...poly.map((p) => p[1]));
        const maxY = Math.max(...poly.map((p) => p[1]));
        for (let k = 0; k < 55; k++) {
          const cx = minX + ((k * 73) % Math.max(10, maxX - minX));
          const cy = minY + ((k * 41) % Math.max(10, maxY - minY));
          nctx.beginPath();
          nctx.arc(cx, cy, (k % 3) + 1.1, 0, Math.PI * 2);
          nctx.fill();
        }
      }

      // Technical lat/lon graticule
      dctx.strokeStyle = "rgba(56, 189, 248, 0.1)";
      dctx.lineWidth = 1;
      for (let lat = 128; lat < 1024; lat += 128) {
        dctx.beginPath();
        dctx.moveTo(0, lat);
        dctx.lineTo(2048, lat);
        dctx.stroke();
      }
      for (let lon = 128; lon < 2048; lon += 128) {
        dctx.beginPath();
        dctx.moveTo(lon, 0);
        dctx.lineTo(lon, 1024);
        dctx.stroke();
      }
    }

    const earthTex = new THREE.CanvasTexture(dayCanvas);
    const nightTex = new THREE.CanvasTexture(nightCanvas);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      emissiveMap: nightTex,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 0.55,
      roughness: 0.72,
      metalness: 0.12,
    });
    const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(5.0, 64, 64), earthMat);
    scene.add(earthMesh);
    earthMeshRef.current = earthMesh;

    // Equatorial & LEO reference ring
    const leoRingPts: THREE.Vector3[] = [];
    const leoR = (6378.137 + 550) * EARTH_SCALE;
    for (let i = 0; i <= 96; i++) {
      const th = (i / 96) * Math.PI * 2;
      leoRingPts.push(new THREE.Vector3(leoR * Math.cos(th), 0, leoR * Math.sin(th)));
    }
    scene.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(leoRingPts),
        new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.45 })
      )
    );

    // Enhanced atmospheric glow
    const atmoMesh = new THREE.Mesh(
      new THREE.SphereGeometry(5.22, 64, 64),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.20,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(atmoMesh);

    // Outer subtle blue halo
    const outerGlow = new THREE.Mesh(
      new THREE.SphereGeometry(5.38, 64, 64),
      new THREE.MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.055,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scene.add(outerGlow);

    // Starfield
    const starGeo = new THREE.BufferGeometry();
    const starCount = 2000;
    const starCoords = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      starCoords[i] = (Math.random() - 0.5) * 400;
      starCoords[i + 1] = (Math.random() - 0.5) * 400;
      starCoords[i + 2] = (Math.random() - 0.5) * 400;
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(starCoords, 3));
    scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.75, transparent: true, opacity: 0.65 })
      )
    );

    const satGroup = new THREE.Group();
    scene.add(satGroup);
    satMarkersRef.current = satGroup;

    const orbitGroup = new THREE.Group();
    scene.add(orbitGroup);
    orbitLinesRef.current = orbitGroup;

    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);
    overlayGroupRef.current = overlayGroup;

    // Camera pointer orbit + zoom controls
    let isDragging = false;
    let prevMousePos = { x: 0, y: 0 };

    const updateCameraPosition = () => {
      const mode = cameraModeRef.current;
      let target = new THREE.Vector3(0, 0, 0);
      if (mode === "follow_sat" && dynamicSatRef.current) {
        target = toThreeVec(dynamicSatRef.current);
      } else if (mode === "follow_deb" && dynamicDebRef.current) {
        target = toThreeVec(dynamicDebRef.current);
      } else if (mode === "relative_view" && dynamicSatRef.current && dynamicDebRef.current) {
        const s = toThreeVec(dynamicSatRef.current);
        const d = toThreeVec(dynamicDebRef.current);
        target = s.clone().add(d).multiplyScalar(0.5);
      }
      targetRef.current.copy(target);

      const sp = sphericalRef.current;
      if (mode === "top_down") {
        camera.position.set(0, sp.radius, 0.01);
        camera.lookAt(0, 0, 0);
      } else {
        const r = mode === "free" ? sp.radius : Math.min(sp.radius, 8.5);
        camera.position.x = target.x + r * Math.sin(sp.phi) * Math.sin(sp.theta);
        camera.position.y = target.y + r * Math.cos(sp.phi);
        camera.position.z = target.z + r * Math.sin(sp.phi) * Math.cos(sp.theta);
        camera.lookAt(target);
      }
    };
    updateCameraPosition();

    const onMouseDown = (e: MouseEvent) => {
      isDragging = true;
      prevMousePos = { x: e.clientX, y: e.clientY };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        const deltaX = e.clientX - prevMousePos.x;
        const deltaY = e.clientY - prevMousePos.y;
        sphericalRef.current.theta -= deltaX * 0.006;
        sphericalRef.current.phi = Math.max(
          0.12,
          Math.min(Math.PI - 0.12, sphericalRef.current.phi - deltaY * 0.006)
        );
        prevMousePos = { x: e.clientX, y: e.clientY };
      }
    };

    const onMouseUp = () => {
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      sphericalRef.current.radius = Math.max(
        6.8,
        Math.min(75.0, sphericalRef.current.radius + e.deltaY * 0.025)
      );
    };

    container.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    container.addEventListener("wheel", onWheel, { passive: false });

    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (earthMeshRef.current) {
        earthMeshRef.current.rotation.y += 0.00035;
      }
      updateCameraPosition();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    };
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(animId);
      container.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      container.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", handleResize);
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  // Render catalog satellites, defunct bodies, debris & Keplerian orbit rings
  useEffect(() => {
    if (!satMarkersRef.current || !orbitLinesRef.current) return;
    const satGroup = satMarkersRef.current;
    const orbitGroup = orbitLinesRef.current;

    while (satGroup.children.length > 0) satGroup.remove(satGroup.children[0]);
    while (orbitGroup.children.length > 0) orbitGroup.remove(orbitGroup.children[0]);

    const activeList = objects.filter((o) => {
      if (o.category === "DEBRIS") return showDebris;
      if (o.status === "DEFUNCT") return showDefunct;
      return showOperational;
    });

    activeList.forEach((obj) => {
      if (!obj.position_teme) return;
      const posVec = toThreeVec(obj.position_teme);

      const isSelected =
        selectedObject?.norad_id === obj.norad_id || secondarySelectedId === obj.norad_id;
      const isDebris = obj.category === "DEBRIS";
      const isDefunctSat = !isDebris && obj.status === "DEFUNCT";

      // Color specification:
      // Operational satellites: cyan (#06b6d4)
      // Defunct satellites: muted blue (#60a5fa)
      // Space debris: orange (#f97316)
      // Selected / High-risk: red/crimson (#ef4444)
      const color = isSelected
        ? 0xef4444
        : isDebris
          ? 0xf97316
          : isDefunctSat
            ? 0x60a5fa
            : 0x06b6d4;

      const size = isSelected ? 0.34 : isDebris ? 0.15 : 0.21;
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(size, 12, 12),
        new THREE.MeshBasicMaterial({ color })
      );
      marker.position.copy(posVec);
      marker.userData = { norad_id: obj.norad_id, obj };
      satGroup.add(marker);

      if (showOrbits && obj.orbital_elements) {
        const sma = Math.min(obj.orbital_elements.semi_major_axis_km, 45000) * EARTH_SCALE;
        const ecc = Math.min(obj.orbital_elements.eccentricity, 0.78);
        const inc = THREE.MathUtils.degToRad(obj.orbital_elements.inclination_deg);
        const raan = THREE.MathUtils.degToRad(obj.orbital_elements.raan_deg);
        const argp = THREE.MathUtils.degToRad(obj.orbital_elements.arg_perigee_deg);

        const curvePoints: THREE.Vector3[] = [];
        const segs = 72;
        for (let i = 0; i <= segs; i++) {
          const nu = (i / segs) * Math.PI * 2;
          const rOrb = (sma * (1 - ecc * ecc)) / (1 + ecc * Math.cos(nu));
          const u = argp + nu;
          const xEci = rOrb * (Math.cos(raan) * Math.cos(u) - Math.sin(raan) * Math.sin(u) * Math.cos(inc));
          const yEci = rOrb * (Math.sin(raan) * Math.cos(u) + Math.cos(raan) * Math.sin(u) * Math.cos(inc));
          const zEci = rOrb * (Math.sin(u) * Math.sin(inc));
          curvePoints.push(new THREE.Vector3(xEci, zEci, -yEci));
        }

        const orbitLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(curvePoints),
          new THREE.LineBasicMaterial({
            color: isSelected ? 0xef4444 : isDebris ? 0xf97316 : isDefunctSat ? 0x60a5fa : 0x0284c7,
            transparent: true,
            opacity: isSelected ? 0.85 : 0.2,
          })
        );
        orbitGroup.add(orbitLine);
      }
    });
  }, [objects, selectedObject, secondarySelectedId, showOperational, showDefunct, showDebris, showOrbits]);

  // Render overlay trajectories (Original Red, Debris Orange, Avoidance Green) & event markers
  useEffect(() => {
    if (!overlayGroupRef.current) return;
    const group = overlayGroupRef.current;
    while (group.children.length > 0) group.remove(group.children[0]);

    const addCurve = (pts: Array<[number, number, number]>, color: number) => {
      if (pts.length < 2) return;
      const vecs = pts.map(toThreeVec);
      group.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(vecs),
          new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.92 })
        )
      );
    };

    if (highlightTrajectory) addCurve(highlightTrajectory, 0xef4444);
    if (debrisTrajectory) addCurve(debrisTrajectory, 0xf97316);
    if (avoidanceTrajectory) addCurve(avoidanceTrajectory, 0x10b981);

    const addSphereMarker = (pos: [number, number, number], color: number, radius: number) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 16, 16),
        new THREE.MeshBasicMaterial({ color })
      );
      m.position.copy(toThreeVec(pos));
      group.add(m);
    };

    if (dynamicSatPos) addSphereMarker(dynamicSatPos, 0x22d3ee, 0.34);
    if (dynamicDebPos) addSphereMarker(dynamicDebPos, 0xf97316, 0.30);
    if (burnPoint) addSphereMarker(burnPoint, 0xfacc15, 0.28);
    if (tcaPoint) addSphereMarker(tcaPoint, 0xef4444, 0.26);
  }, [highlightTrajectory, debrisTrajectory, avoidanceTrajectory, dynamicSatPos, dynamicDebPos, burnPoint, tcaPoint]);

  const raycastHit = (clientX: number, clientY: number) => {
    if (!containerRef.current || !cameraRef.current || !satMarkersRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x, y), cameraRef.current);
    const intersects = raycaster.intersectObjects(satMarkersRef.current.children);
    if (intersects.length > 0 && intersects[0].object.userData?.obj) {
      return {
        obj: intersects[0].object.userData.obj as SatelliteItem,
        x: clientX - rect.left,
        y: clientY - rect.top,
      };
    }
    return null;
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const hit = raycastHit(e.clientX, e.clientY);
    if (hit) onSelectObject(hit.obj);
  };

  const handleCanvasHover = (e: React.MouseEvent<HTMLDivElement>) => {
    const hit = raycastHit(e.clientX, e.clientY);
    setHoveredObj(hit);
  };

  return (
    <div
      ref={containerRef}
      onClick={handleCanvasClick}
      onMouseMove={handleCanvasHover}
      onMouseLeave={() => setHoveredObj(null)}
      className="relative w-full h-full cursor-grab active:cursor-grabbing select-none overflow-hidden"
    >
      {/* Legend Overlay */}
      <div className="absolute top-4 left-4 z-10 glass-panel p-3 rounded-lg flex flex-col gap-1.5 text-[11px] border border-cyan-500/20 pointer-events-none">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan-400"></span>
          <span className="text-slate-200">Operational Satellite</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-400"></span>
          <span className="text-slate-200">Defunct Satellite</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-orange-500"></span>
          <span className="text-slate-200">Orbital Debris</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500"></span>
          <span className="text-slate-200">Conjunction / Original Orbit</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
          <span className="text-slate-200">Avoidance Trajectory</span>
        </div>
      </div>

      {/* Hover Tooltip */}
      {hoveredObj && (
        <div
          style={{ left: Math.min(hoveredObj.x + 14, 720), top: Math.max(12, hoveredObj.y - 12) }}
          className="absolute z-30 pointer-events-none glass-panel-glow px-3 py-2 rounded-lg border border-cyan-400/50 text-[11px] font-mono shadow-xl"
        >
          <div className="font-bold text-white">{hoveredObj.obj.name}</div>
          <div className="text-[10px] text-cyan-300">
            NORAD {hoveredObj.obj.norad_id} · {hoveredObj.obj.regime || "ORBIT"}
          </div>
          <div className="text-[10px] text-slate-300 mt-0.5">
            Alt: {hoveredObj.obj.altitude_km?.toFixed(1)} km · Vel: {hoveredObj.obj.velocity_km_s?.toFixed(2)} km/s
          </div>
        </div>
      )}
    </div>
  );
};
// HMR TEST