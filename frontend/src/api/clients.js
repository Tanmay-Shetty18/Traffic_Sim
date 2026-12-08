import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000',
});

// Attach JWT to API requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

// Authentication APIs
export const registerUser = (data) =>
  api.post('/auth/register', data);

export const loginUser = (data) =>
  api.post('/auth/login', data);

export const getCurrentUser = () =>
  api.get('/auth/me');

// Existing simulation APIs
export const geocodePlace = (query) =>
  api.get('/geocode', { params: { q: query } });

export const startSimulation = (bounds) =>
  api.post('/simulate', { bounds });

export const getJobStatus = (jobId) =>
  api.get(`/status/${jobId}`);

export const getSimulationResult = (jobId) =>
  api.get(`/results/${jobId}`);

export const downloadReport = (jobId) =>
  api.get(`/report/${jobId}`, {
    responseType: 'blob'
  });

export default api;

export const getNetworkGeoJson = (jobId) => api.get(`/network/${jobId}`);