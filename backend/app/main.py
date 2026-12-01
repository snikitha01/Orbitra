"""
ORBITRA Main FastAPI Application.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
import os
from app.api.routes import satellites, conjunctions, avoidance, analytics

app = FastAPI(
    title="ORBITRA Aerospace Conjunction & Avoidance API",
    description="Space Debris Intelligence, Collision Prediction & Autonomous Avoidance Simulation Platform",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(satellites.router, prefix="/api/satellites", tags=["Satellites & Debris"])
app.include_router(conjunctions.router, prefix="/api/conjunctions", tags=["Conjunctions"])
app.include_router(avoidance.router, prefix="/api/avoidance", tags=["Avoidance & Simulation"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["Analytics & Insights"])

# Mount built frontend dist if available
frontend_dist = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist")
)
if os.path.exists(frontend_dist):
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")
else:
    @app.get("/")
    def root():
        return {
            "platform": "ORBITRA",
            "system": "Aerospace Mission Control & Collision Avoidance Platform",
            "status": "OPERATIONAL",
            "endpoints": {
                "docs": "/docs",
                "satellites": "/api/satellites/objects",
                "active_alerts": "/api/conjunctions/active_alerts",
                "status": "/api/satellites/status"
            }
        }
