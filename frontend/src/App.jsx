// ── App.jsx ───────────────────────────────────────────────
// Root routing with MotionConfig, 3D SpaceWarpCanvas, Sonner Toasts, and Page Transitions.

import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { PageLayout } from './components/layout/PageLayout';
import { SpaceWarpCanvas } from './components/3d/SpaceWarpCanvas';
import { ScrollProgressBar } from './components/hud/ScrollProgressBar';
import { AuthPage }      from './pages/auth/AuthPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { EventsPage }    from './pages/events/EventsPage';
import { AttackersPage } from './pages/attackers/AttackersPage';

function FullScreenLoader() {
  return (
    <div
      style={{
        display: 'grid',
        placeItems: 'center',
        minHeight: '100vh',
        color: '#00EEFF',
        fontFamily: 'var(--font-pixel)',
        letterSpacing: '0.1em',
      }}
    >
      INITIALIZING STARBASE HUD...
    </div>
  );
}

function ProtectedRoute({ children, warpPaused, onToggleWarp }) {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <FullScreenLoader />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  return (
    <PageLayout warpPaused={warpPaused} onToggleWarp={onToggleWarp}>
      {children}
    </PageLayout>
  );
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

function AppRoutes({ warpPaused, onToggleWarp }) {
  const location = useLocation();
  const isAuth = location.pathname === '/auth';

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={isAuth ? 'auth' : 'shell'}
        initial={{ opacity: 0, scale: 0.985 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.985 }}
        transition={{ duration: 0.2 }}
        style={{ flex: 1, display: 'flex', flexDirection: 'column' }}
      >
        <Routes location={location}>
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
              <ProtectedRoute warpPaused={warpPaused} onToggleWarp={onToggleWarp}>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/events"
            element={
              <ProtectedRoute warpPaused={warpPaused} onToggleWarp={onToggleWarp}>
                <EventsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/attackers"
            element={
              <ProtectedRoute warpPaused={warpPaused} onToggleWarp={onToggleWarp}>
                <AttackersPage />
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  const [warpPaused, setWarpPaused] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <SpaceWarpCanvas paused={warpPaused} />
      <ScrollProgressBar />
      <Toaster
        position="bottom-right"
        toastOptions={{
          style: {
            background: '#070E2B',
            color: '#FFFFFF',
            border: '2px solid #00EEFF',
            borderRadius: '2px',
            boxShadow: '4px 4px 0 #070C1F',
            fontFamily: 'var(--font-body)',
            fontWeight: 700,
          },
        }}
      />
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes
            warpPaused={warpPaused}
            onToggleWarp={() => setWarpPaused((p) => !p)}
          />
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
