import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes, useOutletContext } from 'react-router-dom';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { AuthPage } from './features/auth/AuthPage';
import { CounterpartiesView } from './features/counterparties/CounterpartiesView';
import { CounterpartyDetailView } from './features/counterparties/CounterpartyDetailView';
import { InvoiceDetailView } from './features/invoices/InvoiceDetailView';
import { InvoicesView } from './features/invoices/InvoicesView';
import { RemindersView } from './features/reminders/RemindersView';
import { WorkspaceSetupPage } from './features/workspaces/WorkspaceSetupPage';
import { WorkspaceOverview, WorkspaceShell } from './features/workspaces/WorkspaceShell';

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="container">Checking session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function CounterpartiesRoute() {
  const { currentRole } = useOutletContext<{ currentRole: string }>();
  return <CounterpartiesView currentRole={currentRole} />;
}

function InvoiceDetailRoute() {
  const { currentRole } = useOutletContext<{ currentRole: string }>();
  return <InvoiceDetailView currentRole={currentRole} />;
}

function RemindersRoute() {
  const { currentRole } = useOutletContext<{ currentRole: string }>();
  return <RemindersView currentRole={currentRole} />;
}

function AppRoutes() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <div className="container">Loading Supplier Check...</div>;
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/workspaces" replace /> : <AuthPage />} />
      <Route
        path="/workspaces"
        element={
          <ProtectedRoute>
            <WorkspaceSetupPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workspaces/:workspaceId"
        element={
          <ProtectedRoute>
            <WorkspaceShell />
          </ProtectedRoute>
        }
      >
        <Route index element={<WorkspaceOverview />} />
        <Route path="counterparties" element={<CounterpartiesRoute />} />
        <Route path="counterparties/:counterpartyId" element={<CounterpartyDetailView />} />
        <Route path="invoices" element={<InvoicesView />} />
        <Route path="invoices/:invoiceId" element={<InvoiceDetailRoute />} />
        <Route path="reminders" element={<RemindersRoute />} />
      </Route>
      <Route path="*" element={<Navigate to={user ? '/workspaces' : '/login'} replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
