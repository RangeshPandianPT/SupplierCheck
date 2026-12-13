import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { AuthPage } from './features/auth/AuthPage';
import { WorkspaceSetupPage } from './features/workspaces/WorkspaceSetupPage';
import { WorkspaceShell } from './features/workspaces/WorkspaceShell';

const queryClient = new QueryClient();

function ProtectedRoute({ children }: { children: JSX.Element }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <div className="container">Checking session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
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
      />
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
