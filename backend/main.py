import time
import uuid
from functools import lru_cache
from pathlib import Path

import requests
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from network_builder import NetworkBuildError, build_network, validate_bounds
from database import Base, engine
from auth import router as auth_router
import models

app = FastAPI(title="Traffic-Sim Backend")

Base.metadata.create_all(bind=engine)

app.include_router(auth_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://traffic-sim-frontend.vercel.app",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {"message": "Traffic-Sim backend is running. See /docs for the API."}


@app.get("/health")
def health_check():
    return {"status": "ok"}


class Bounds(BaseModel):
    north: float
    south: float
    east: float
    west: float


class SimulateRequest(BaseModel):
    bounds: Bounds


# In-memory job store. Lost on restart; real persistence comes in Stage 5.
jobs = {}


def run_job(job_id: str):
    """Runs in the background: builds the real SUMO network."""
    job = jobs[job_id]

    def set_stage(i):
        job["stageIndex"] = i

    try:
        job["network"] = build_network(job_id, job["bounds"], set_stage)
        job["networkDoneAt"] = time.time()
    except NetworkBuildError as e:
        job["status"] = "failed"
        job["error"] = str(e)
    except Exception as e:
        print("unexpected error:", repr(e))
        job["status"] = "failed"
        job["error"] = "Something went wrong while building the network."


@app.post("/simulate")
def start_simulation(request: SimulateRequest, background_tasks: BackgroundTasks):
    bounds = request.bounds.model_dump()
    try:
        validate_bounds(bounds)
    except NetworkBuildError as e:
        raise HTTPException(status_code=400, detail=str(e))

    job_id = str(uuid.uuid4())
    jobs[job_id] = {
        "status": "running",
        "stageIndex": 0,
        "startedAt": time.time(),
        "bounds": bounds,
        "network": None,
        "networkDoneAt": None,
        "error": None,
    }
    background_tasks.add_task(run_job, job_id)
    return {"jobId": job_id}

def make_mock_trips(b: dict):
    """Placeholder trips placed inside the selected area, until real SUMO vehicles exist."""
    def pt(fx, fy):
        return [b["west"] + (b["east"] - b["west"]) * fx, b["south"] + (b["north"] - b["south"]) * fy]

    return [
        {"path": [pt(0.2, 0.2), pt(0.5, 0.5), pt(0.8, 0.8)], "timestamps": [0, 10, 20], "vehicleType": "car"},
        {"path": [pt(0.2, 0.8), pt(0.5, 0.5), pt(0.8, 0.2)], "timestamps": [0, 5, 15], "vehicleType": "twoWheeler"},
    ]
@app.get("/status/{job_id}")
def get_status(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    if job["status"] == "failed":
        return {"status": "failed", "stageIndex": job["stageIndex"], "error": job["error"]}

    # Still fetching roads or converting: real progress.
    if job["networkDoneAt"] is None:
        return {"status": "running", "stageIndex": job["stageIndex"]}

    # Network is built. Remaining stages stay fake until the behavior engine exists.
    elapsed = time.time() - job["networkDoneAt"]
    stage_index = min(2 + int(elapsed // 2), 4)
    job["stageIndex"] = stage_index
    if stage_index >= 4:
        job["status"] = "complete"

    response = {
        "status": job["status"],
        "stageIndex": stage_index,
        "network": {
            "edges": job["network"]["edges"],
            "junctions": job["network"]["junctions"],
            "components": job["network"].get("components"),
            "largestShare": job["network"].get("largestShare"),
        },
    }

    if job["status"] == "complete":
        response["bounds"] = job["bounds"]
        response["trips"] = make_mock_trips(job["bounds"])
        response["speedOverTime"] = [
            {"time": 0, "avgSpeed": 24},
            {"time": 10, "avgSpeed": 21},
            {"time": 20, "avgSpeed": 19},
        ]
        response["vehicleMix"] = [
            {"type": "car", "count": 120},
            {"type": "twoWheeler", "count": 340},
        ]
        response["validation"] = {"mape": 8.4, "geh": 3.1}

    return response


@app.get("/network/{job_id}")
def get_network(job_id: str):
    job = jobs.get(job_id)
    if not job or not job["network"] or not job["network"].get("geojsonFile"):
        raise HTTPException(status_code=404, detail="Network not available")
    path = Path(job["network"]["geojsonFile"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="Network not available")
    return FileResponse(path, media_type="application/geo+json")


NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
NOMINATIM_HEADERS = {"User-Agent": "traffic-sim-student-project/0.1 (college major project)"}


@lru_cache(maxsize=256)
def _geocode(q: str):
    r = requests.get(
        NOMINATIM_URL,
        params={"q": q, "format": "jsonv2", "limit": 5, "countrycodes": "in"},
        headers=NOMINATIM_HEADERS,
        timeout=10,
    )
    r.raise_for_status()
    return [
        {
            "name": p["display_name"],
            "lat": float(p["lat"]),
            "lon": float(p["lon"]),
            "bbox": [float(x) for x in p["boundingbox"]],  # south, north, west, east
        }
        for p in r.json()
    ]


@app.get("/geocode")
def geocode(q: str):
    q = q.strip()
    if len(q) < 3:
        raise HTTPException(status_code=400, detail="Query too short")
    try:
        return _geocode(q.lower())
    except requests.RequestException:
        raise HTTPException(status_code=502, detail="Search service unavailable")