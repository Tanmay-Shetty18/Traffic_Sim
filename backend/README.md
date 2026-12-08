# Traffic-Sim

Smart road network simulation platform with an India-calibrated vehicle behavior engine.
Select an area on a map; the backend downloads the roads from OpenStreetMap,
builds a SUMO network, and (in later stages) simulates mixed traffic.

## Structure
- `frontend/`  React + Vite + Leaflet UI
- `backend/`   FastAPI service (OSM download, SUMO network build, job status)

## Requirements
- Node.js 18+
- Python 3.10+
- SUMO (https://sumo.dlr.de/docs/Downloads.php). `netconvert` must be on your PATH.
  Check with: `netconvert --version`

## Run the backend
    cd backend
    python -m venv venv
    venv\Scripts\activate        (Windows)
    pip install -r requirements.txt
    uvicorn main:app --reload

API docs: http://localhost:8000/docs

## Run the frontend
    cd frontend
    npm install
    npm run dev

Optional: create `frontend/.env` with `VITE_API_BASE_URL=http://localhost:8000`.

## Status
Stage 4 (OSM to SUMO network pipeline) in progress. Vehicle simulation, calibration
and validation against the Pune junction counts come in later stages.