# ORBITRA
### Predict. Protect. Preserve Earth's Orbital Future.

ORBITRA is an aerospace intelligence, space debris tracking, collision prediction, and autonomous avoidance simulation platform. It models real-time orbital mechanics, performs conjunction screening across cataloged bodies, and numerically simulates minimum-fuel collision avoidance maneuvers using Cowell Runge-Kutta numerical integration with Earth gravitational and J2 zonal harmonic perturbation models.

---

## Architecture Overview

```
orbitra/
├── backend/
│   ├── app/
│   │   ├── main.py                     # Unified FastAPI application & Static Frontend Mount
│   │   ├── api/routes/
│   │   │   ├── satellites.py           # Real-time SGP4 propagation, TLE catalog, orbit paths
│   │   │   ├── conjunctions.py         # Conjunction screening, miss distance, risk ranking
│   │   │   ├── avoidance.py            # Avoidance maneuver planning & custom burn sandbox
│   │   │   └── analytics.py            # Orbital population & sustainability metrics
│   │   ├── services/
│   │   │   ├── astrodynamics.py        # WGS84, Earth gravity parameter, J2 constants
│   │   │   ├── coordinate_transform.py # TEME, ECEF, ECI, and Bowring Geodetic transforms
│   │   │   ├── orbital_propagation.py  # SGP4 & Cowell RK4 with J2 perturbation
│   │   │   ├── conjunction_screening.py# Golden-section TCA & Miss-Distance refinement
│   │   │   ├── pure_optimizer.py       # Zero-C-dependency Golden Section & Nelder-Mead simplex
│   │   │   ├── maneuver_optimizer.py   # LVLH impulse transformations & optimal delta-v solver
│   │   │   └── data_ingestion.py       # CelesTrak GP API ingestion with bundled offline fallback
│   │   └── schemas/schemas.py          # Pydantic schema validation
│   └── tests/
│       └── test_astrodynamics.py       # Automated astrodynamics test suite
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── globe/Globe3D.tsx       # Procedural 3D Earth, Orbit lines, Satellite markers
    │   │   ├── layout/Sidebar.tsx      # Aerospace mission control navigation
    │   │   └── panels/ObjectDetailPanel.tsx # Instantaneous TEME state & Keplerian elements
    │   ├── pages/
    │   │   ├── MissionControl.tsx      # Central tactical 3D dashboard & active alerts
    │   │   ├── CollisionSimulator.tsx  # Cinematic scrubber & encounter timeline
    │   │   ├── AvoidancePlanner.tsx    # Candidate matrix, optimal phasing burn & sandbox
    │   │   ├── SatelliteRegistry.tsx   # Catalog search & filtering
    │   │   └── AnalyticsPage.tsx       # Kessler density charts & sustainability directives
    │   └── services/api.ts             # REST client for astrodynamics endpoints
```

---

## Astrodynamics & Scientific Methodology

1. **Orbital Propagation**:
   - **SGP4 (Simplified General Perturbations 4)** is used to propagate cataloged Two-Line Element (TLE) sets in the True Equator, Mean Equinox (TEME) quasi-inertial frame.
   - For post-maneuver trajectory modification, a high-order numerical **Cowell Runge-Kutta 4 (RK4)** integrator models point-mass gravity ($-\mu \mathbf{r}/r^3$) and the **Earth oblateness perturbation ($J_2 = 1.08262668 \times 10^{-3}$)**.
2. **Coordinate Handling**:
   - Conversions between TEME and Earth-Centered Earth-Fixed (ECEF) are performed using Greenwich Mean Sidereal Time (GMST) rotations and Bowring's method for WGS84 Geodetic coordinates (Latitude, Longitude, Altitude).
3. **Conjunction Screening & TCA Refinement**:
   - Coarse screening detects local minima within a target prediction horizon ($24-48\text{ hours}$).
   - Golden-Section Search refines the exact Time of Closest Approach (TCA) and miss distance to sub-kilometer precision.
   - Proximity score and risk levels are designated as **Geometric Screening Scores (GSS)** when formal cross-track covariance matrices are not available, maintaining rigorous aerospace transparency.
4. **Autonomous Avoidance Optimization**:
   - Computes impulses in the Local Vertical Local Horizontal (LVLH / RTN) coordinate frame.
   - Evaluates along-track phasing burns ($\Delta V_t$), which are up to two orders of magnitude more fuel-efficient than cross-track burns for multi-orbit lead times.
   - Uses multi-candidate comparison and numerical minimization to achieve user-specified safety clearance margins while minimizing total $\Delta V$.

---

## Quick Start & Execution

### 1. Backend & Server Setup
```bash
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
- Open browser at `http://127.0.0.1:8000` to access the full ORBITRA Mission Control console.
- Interactive API documentation is available at `http://127.0.0.1:8000/docs`.

### 2. Frontend Development Server (Optional)
```bash
cd frontend
npm run dev
```

### 3. Automated Astrodynamics Test Suite
Run the scientific test suite validating SGP4 propagation, Keplerian element transformations, coordinate transformations, and Cowell RK4 maneuver impulses:
```bash
python backend/tests/test_astrodynamics.py
```
Expected output:
```
✓ SGP4 Propagation validated: r=6680.64 km, v=7.727 km/s
✓ Keplerian conversion validated: Period=93.15 min, e=0.000988
✓ Coordinate transforms validated: Lat=0.00°, Lon=-69.37°, Alt=421.86 km
✓ Numerical Cowell RK4 (with J2) validated: 10 steps evaluated
✓ LVLH Burn simulation validated: Delta-V=0.5 m/s, New Miss Distance=12139.1007 km

ALL SCIENTIFIC CORE TESTS PASSED SUCCESSFULLY!
```

---

## Research & Educational Disclaimer
*ORBITRA is an educational and research simulation platform. Simulated maneuvers and collision predictions are mathematical demonstrations of astrodynamics principles and are not certified flight commands for operational spacecraft.*
