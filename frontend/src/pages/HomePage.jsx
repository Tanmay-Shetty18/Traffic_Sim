import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AreaSelectMap from '../components/AreaSelectMap';
import { startSimulation } from '../api/clients';
import { useAuth } from '../context/AuthContext';

export default function HomePage() {
  const [bounds, setBounds] = useState(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const navigate = useNavigate();

  const handleStart = async () => {
    setStartError(null);
    setStarting(true);
    try {
      const { data } = await startSimulation(bounds);
      navigate(`/simulation/${data.jobId}`);
    } catch (err) {
      setStartError(
        err.response?.data?.detail || 'Could not start the simulation. Is the backend running?'
      );
      setStarting(false);
    }
  };

  const { user, logout } = useAuth();

  return (
    <div>
      <header className="app-header">
        <div className="app-header__brand">
          <span className="app-header__dot" />
          <span className="app-header__title">Traffic-Sim</span>
        </div>
        <span className="app-header__tagline">India-calibrated road network simulation</span>
        <div>
          <span>Welcome, {user?.full_name}  </span>

            <button style={{ backgroundColor: 'red', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}
              onClick={() => {
                logout();
                navigate('/');
              }}
            >
              Logout
            </button>
        </div>
      </header>

      <div className="map-shell">
        <div className="map-card">
          <AreaSelectMap onAreaSelected={setBounds} />
        </div>

        {!bounds && (
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 12 }}>
            Draw a rectangle or polygon on the map to select your simulation area.
          </p>
        )}

        <button className="start-btn" disabled={!bounds || starting} onClick={handleStart}>
          {starting ? 'Starting...' : 'Start Simulation'}
        </button>
         {startError && (
          <p style={{ color: 'red', fontSize: 14, marginTop: 8 }}>{startError}</p>
        )}
      </div>
    </div>
  );
}