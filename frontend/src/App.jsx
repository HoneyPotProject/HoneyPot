import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { StreamProvider } from './context/StreamContext';
import { ToastProvider } from './context/ToastContext';
import { useAuth } from './hooks/useAuth';
import { AppShell } from './components/layout/AppShell';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { EventsPage } from './pages/EventsPage';
import { AttackersPage } from './pages/AttackersPage';
import { AttackerDetailPage } from './pages/AttackerDetailPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DefensePage } from './pages/DefensePage';
import { HoneyPortsStudioPage } from './pages/HoneyPortsStudioPage';
import { SystemPage } from './pages/SystemPage';

function Splash() {
  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', color: 'var(--accent-primary)', fontWeight: 600 }} className="mono">
      INITIALIZING HONEYGRID SOC...
    </div>
  );
}

function Protected({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <Splash />;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  return (
    <StreamProvider enabled={true}>
      <AppShell>{children}</AppShell>
    </StreamProvider>
  );
}

function PublicOnly({ children }) {
  const { isAuthenticated, initializing } = useAuth();
  if (initializing) return <Splash />;
  if (isAuthenticated) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<PublicOnly><AuthPage /></PublicOnly>} />
            <Route path="/dashboard" element={<Protected><DashboardPage /></Protected>} />
            <Route path="/live" element={<Protected><LiveMonitoringPage /></Protected>} />
            <Route path="/events" element={<Protected><EventsPage /></Protected>} />
            <Route path="/attackers" element={<Protected><AttackersPage /></Protected>} />
            <Route path="/attackers/:ip" element={<Protected><AttackerDetailPage /></Protected>} />
            <Route path="/honeyports" element={<Protected><HoneyPortsStudioPage /></Protected>} />
            <Route path="/defense" element={<Protected><DefensePage /></Protected>} />
            <Route path="/analytics" element={<Protected><AnalyticsPage /></Protected>} />
            <Route path="/system" element={<Protected><SystemPage /></Protected>} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ToastProvider>
  );
}
