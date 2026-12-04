// ── App.jsx ───────────────────────────────────────────────

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { EffectsProvider1 } from './context/EffectsContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { useAuth } from './hooks/useAuth';
import { PageLayout } from './components/layout/PageLayout';
import { BlackHoleBackdrop } from './components/effects/BlackHoleBackdrop';
import { StarfieldParallax } from './components/effects/StarfieldParallax';
import { BootIntro } from './components/effects/BootIntro';
import { ToastStack } from './components/primitives';
import { AuthPage }           from './pages/auth/AuthPage';
import { DashboardPage }      from './pages/dashboard/DashboardPage';
import { EventsPage }         from './pages/events/EventsPage';
import { AttackersPage }      from './pages/attackers/AttackersPage';
import { AttackerDetailPage } from './pages/attackers/AttackerDetailPage';
import { AnalyticsPage }      from './pages/analytics/AnalyticsPage';
import { SystemPage }         from './pages/system/SystemPage';

function FullScreenLoader() {
  return (
    <div
      style={{
        display: 'grid',
        placeItems: 'center',
        minHeight: '100dvh',
        color: 'var(--color-accent-cyan)',
        fontFamily: 'var(--font-display)',
        fontSize: '0.75rem',
        letterSpacing: '0.1em',
      }}
    >
      INITIALIZING STARBASE...
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <FullScreenLoader />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  return <PageLayout>{children}</PageLayout>;
}

function PublicRoute({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <FullScreenLoader />;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return children;
}

function RootRedirect() {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <FullScreenLoader />;
  return <Navigate to={isAuthenticated ? '/dashboard' : '/auth'} replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/auth"
        element={
          <PublicRoute>
            <AuthPage />
          </PublicRoute>
        }
      />
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/events"
        element={
          <ProtectedRoute>
            <EventsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/events/:eventId"
        element={
          <ProtectedRoute>
            <EventsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/attackers"
        element={
          <ProtectedRoute>
            <AttackersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/attackers/:ip"
        element={
          <ProtectedRoute>
            <AttackerDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/analytics"
        element={
          <ProtectedRoute>
            <AnalyticsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/system"
        element={
          <ProtectedRoute>
            <SystemPage />
          </ProtectedRoute>
        }
      />
      <Route path="/" element={<RootRedirect />} />
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <EffectsProvider1>
        <ToastProvider>
          <BrowserRouter>
            <AuthProvider>
              <StarfieldParallax />
              <BlackHoleBackdrop />
              <AppRoutes />
              <ToastStack />
              <BootIntro />
            </AuthProvider>
          </BrowserRouter>
        </ToastProvider>
      </EffectsProvider1>
    </ThemeProvider>
  );
}
