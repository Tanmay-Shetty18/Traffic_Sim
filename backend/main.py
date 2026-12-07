import time
import uuid
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import requests
from functools import lru_cache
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


@app.get("/health")
def health_check():
    return {"status": "ok"}


# --- Request/response shapes ---
# Pydantic models like this do two things: validate incoming data
# (reject bad requests automatically) and show up in /docs so the
# API is self-documenting.

class Bounds(BaseModel):
    north: float
    south: float
    east: float
    west: float


class SimulateRequest(BaseModel):
    bounds: Bounds


# In-memory "database" for now — a plain dict. Fine for development;
# this disappears every time the server restarts. Real persistence
# (PostgreSQL, per your doc) comes later.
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
    bounds = request.bounds.dict()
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


@app.get("/status/{job_id}")
def get_status(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    # Fake progress: advance one stage every 2 seconds since start,
    # so your frontend's JobStatus polling has something real to show
    # instead of jumping straight to "complete."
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
        "network": {"edges": job["network"]["edges"], "junctions": job["network"]["junctions"]},
    }

    if job["status"] == "complete":
        response["trips"] = [
            {
                "path": [[72.877, 19.076], [72.879, 19.078], [72.881, 19.080]],
                "timestamps": [0, 10, 20],
                "vehicleType": "car",
            },
            {
                "path": [[72.876, 19.075], [72.878, 19.077], [72.880, 19.079]],
                "timestamps": [0, 5, 15],
                "vehicleType": "twoWheeler",
            },
        ]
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