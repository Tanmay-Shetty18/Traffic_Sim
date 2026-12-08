import { useEffect, useState } from 'react';
import { getJobStatus } from '../api/clients';

const STAGES = [
  'Fetching OSM data',
  'Building SUMO network (netconvert)',
  'Preparing vehicles and demand',
  'Running behavior-engine simulation',
  'Done',
];

export default function JobStatus({ jobId, onComplete }) {
  const [stageIndex, setStageIndex] = useState(0);
  const [network, setNetwork] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!jobId) return;
    const interval = setInterval(async () => {
      try {
        const { data } = await getJobStatus(jobId);
        setStageIndex(data.stageIndex);
        if (data.network) setNetwork(data.network);

        if (data.status === 'failed') {
          clearInterval(interval);
          setError(data.error || 'The simulation failed.');
        } else if (data.status === 'complete') {
          clearInterval(interval);
          onComplete(data);
        }
      } catch (err) {
        clearInterval(interval);
        if (err.response?.status === 404) {
          setError('This job was not found. The server may have restarted, so please start a new simulation.');
        } else {
          setError('Could not reach the backend. Please try again.');
        }
      }
    }, 2000); // poll every 2 seconds
    return () => clearInterval(interval);
  }, [jobId]);

  if (error) {
    return (
      <div style={{ padding: 16 }}>
        <p style={{ color: 'red' }}>{error}</p>
        <a href="/">Back to the map</a>
      </div>
    );
  }

  return (
    <div style={{ padding: 16 }}>
      <ol>
        {STAGES.map((s, i) => (
          <li key={s} style={{ fontWeight: i === stageIndex ? 'bold' : 'normal' }}>
            {i < stageIndex ? '✅' : i === stageIndex ? '⏳' : '⬜'} {s}
          </li>
        ))}
      </ol>
      {network && (
        <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
          Network built: {network.edges} road segments, {network.junctions} junctions.
        </p>
      )}
    </div>
  );
}