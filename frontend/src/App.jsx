import {
  BrowserRouter,
  Routes,
  Route
} from 'react-router-dom';

import LandingPage from './pages/LandingPage';
import HomePage from './pages/HomePage';
import SimulationPage from './pages/SimulationPage';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';

import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';

import './App.css';
import './auth.css';

export default function App() {

  return (

    <BrowserRouter>

      <AuthProvider>

        <Routes>

          {/* Public routes */}

          <Route path="/" element={<LandingPage />} />

          <Route path="/login" element={<LoginPage />} />

          <Route path="/register" element={<RegisterPage />} />


          {/* Protected routes */}

          <Route element={<ProtectedRoute />}>

            <Route
              path="/select"
              element={<HomePage />}
            />

            <Route
              path="/simulation/:jobId"
              element={<SimulationPage />}
            />

          </Route>

        </Routes>

      </AuthProvider>

    </BrowserRouter>

  );
}