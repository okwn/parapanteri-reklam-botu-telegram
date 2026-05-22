import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState, lazy, Suspense } from 'react';
import { AdminLayout } from './layouts/AdminLayout';
import { ToastProvider } from './components/ui/Toast';
import { authApi } from './api/client';

const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const Campaigns = lazy(() => import('./pages/Campaigns').then(m => ({ default: m.Campaigns })));
const CampaignDetail = lazy(() => import('./pages/CampaignDetail').then(m => ({ default: m.CampaignDetail })));
const CampaignForm = lazy(() => import('./pages/CampaignForm').then(m => ({ default: m.CampaignForm })));
const Groups = lazy(() => import('./pages/Groups').then(m => ({ default: m.Groups })));
const Posts = lazy(() => import('./pages/Posts').then(m => ({ default: m.Posts })));
const DeliveryLogs = lazy(() => import('./pages/DeliveryLogs').then(m => ({ default: m.DeliveryLogs })));
const SchedulerStatus = lazy(() => import('./pages/SchedulerStatus').then(m => ({ default: m.SchedulerStatus })));
const Admins = lazy(() => import('./pages/Admins').then(m => ({ default: m.Admins })));
const Settings = lazy(() => import('./pages/Settings').then(m => ({ default: m.Settings })));
const Login = lazy(() => import('./pages/Login').then(m => ({ default: m.Login })));

function LoadingSpinner() {
  return (
    <div className="min-h-screen bg-[#0f1117] flex items-center justify-center">
      <svg className="animate-spin h-8 w-8 text-[#f59e0b]" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
      </svg>
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setAuthenticated(false);
      setChecking(false);
      return;
    }
    authApi.me()
      .then(() => setAuthenticated(true))
      .catch(() => {
        localStorage.removeItem('token');
        setAuthenticated(false);
      })
      .finally(() => setChecking(false));
  }, []);

  if (checking) return <LoadingSpinner />;
  if (!authenticated) return <Navigate to="/login" state={{ from: location }} replace />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="min-h-screen bg-[#0f1117] flex flex-col items-center justify-center text-center px-4">
      <h1 className="text-6xl font-bold text-[#f59e0b] mb-4">404</h1>
      <h2 className="text-xl font-semibold text-[#f0f0f0] mb-2">Page not found</h2>
      <p className="text-[#8b92a5] mb-6">The page you're looking for doesn't exist or has been moved.</p>
      <a href="/dashboard" className="px-4 py-2 bg-[#f59e0b] text-white rounded-lg hover:bg-[#d97706] transition-colors">
        Go to Dashboard
      </a>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <ToastProvider />
      <Suspense fallback={<LoadingSpinner />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={
            <ProtectedRoute>
              <AdminLayout />
            </ProtectedRoute>
          }>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="campaigns" element={<Campaigns />} />
            <Route path="campaigns/new" element={<CampaignForm />} />
            <Route path="campaigns/:id" element={<CampaignDetail />} />
            <Route path="campaigns/:id/edit" element={<CampaignForm />} />
            <Route path="groups" element={<Groups />} />
            <Route path="posts" element={<Posts />} />
            <Route path="delivery-logs" element={<DeliveryLogs />} />
            <Route path="scheduler" element={<SchedulerStatus />} />
            <Route path="admins" element={<Admins />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;