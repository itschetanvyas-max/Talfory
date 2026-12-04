import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { DataProvider } from '@/data/provider';
import { PageSkeleton, ToastProvider } from '@/components/ui';
import { DataProviderRoot, useData } from './DataContext';
import { AppLayout } from './AppLayout';
const LoginPage = lazy(() => import('@/features/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
import { ErrorBoundary } from './ErrorBoundary';

const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const TalentDiscoveryPage = lazy(() => import('@/features/talent/TalentDiscoveryPage'));
const ProfilePage = lazy(() => import('@/features/profile/ProfilePage'));
const CompaniesPage = lazy(() => import('@/features/companies/CompaniesPage'));
const CompanyDetailPage = lazy(() => import('@/features/companies/CompanyDetailPage'));
const ForecastingPage = lazy(() => import('@/features/forecasting/ForecastingPage'));
const ListsPage = lazy(() => import('@/features/talent/ListsPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const JobsPage = lazy(() => import('@/features/matching/JobsPage'));
const NewJobPage = lazy(() => import('@/features/matching/NewJobPage'));
const JobMatchPage = lazy(() => import('@/features/matching/JobMatchPage'));
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, loading } = useData();
  const location = useLocation();
  if (loading) return <div className="p-8"><PageSkeleton /></div>;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Suspense fallback={null}><LoginPage /></Suspense>} />
      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Suspense fallback={<PageSkeleton />}><DashboardPage /></Suspense>} />
        <Route path="talent" element={<Suspense fallback={<PageSkeleton />}><TalentDiscoveryPage /></Suspense>} />
        <Route path="talent/:id" element={<Suspense fallback={<PageSkeleton />}><ProfilePage /></Suspense>} />
        <Route path="lists" element={<Suspense fallback={<PageSkeleton />}><ListsPage /></Suspense>} />
        <Route path="companies" element={<Suspense fallback={<PageSkeleton />}><CompaniesPage /></Suspense>} />
        <Route path="companies/:id" element={<Suspense fallback={<PageSkeleton />}><CompanyDetailPage /></Suspense>} />
        <Route path="forecasting" element={<Suspense fallback={<PageSkeleton />}><ForecastingPage /></Suspense>} />
        <Route path="matching" element={<Suspense fallback={<PageSkeleton />}><JobsPage /></Suspense>} />
        <Route path="matching/new" element={<Suspense fallback={<PageSkeleton />}><NewJobPage /></Suspense>} />
        <Route path="matching/:id" element={<Suspense fallback={<PageSkeleton />}><JobMatchPage /></Suspense>} />
        <Route path="reports" element={<Suspense fallback={<PageSkeleton />}><ReportsPage /></Suspense>} />
        <Route path="settings/*" element={<Suspense fallback={<PageSkeleton />}><SettingsPage /></Suspense>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App({ provider, initialPath }: { provider: DataProvider; initialPath?: string }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } }));
  const Router = initialPath ? MemoryRouter : BrowserRouter;
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <DataProviderRoot provider={provider}>
          <ToastProvider>
            <Router {...(initialPath ? { initialEntries: [initialPath] } : {})}>
              <AppRoutes />
            </Router>
          </ToastProvider>
        </DataProviderRoot>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
