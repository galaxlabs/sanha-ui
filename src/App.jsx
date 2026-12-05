import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ErrorBoundary } from './components/UI/ErrorBoundary';
import AppLayout from './components/Layout/AppLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ClientDashboard from './pages/ClientDashboard';
import QueryList from './pages/QueryList';
import QueryForm from './pages/QueryForm';
import ClientsPage from './pages/ClientsPage';
import QueryTypes from './pages/QueryTypes';
import RawMaterials from './pages/RawMaterials';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Messages from './pages/Inbox';
import PrintQuery from './pages/PrintQuery';
import PrintBulk from './pages/PrintBulk';
import PrintGrouped from './pages/PrintGrouped';
import PrintReport from './pages/PrintReport';
import ClientReport from './pages/ClientReport';
import Learning from './pages/Learning';
import References from './pages/References';
import KnowledgeAdmin from './pages/KnowledgeAdmin';
import Masters from './pages/Masters';
import EmailLog from './pages/EmailLog';
import MonthlyEmail from './pages/MonthlyEmail';
import EmailCompose from './pages/EmailCompose';
import Mailbox from './pages/Mailbox';
import EmailHub from './pages/EmailHub';
import SettingsHub from './pages/SettingsHub';
import KnowledgeHub from './pages/KnowledgeHub';
import MessagesHub from './pages/MessagesHub';
import BulkImport from './pages/BulkImport';
import PortalTemplates from './pages/PortalTemplates';
import MaterialMemory from './pages/MaterialMemory';
import Chat from './pages/Chat';
import ClientResources from './pages/ClientResources';
import StaffReviewPage from './pages/StaffReviewPage';
import ChatAgentConfig from './pages/ChatAgentConfig';
import { AppSkeleton } from './components/UI/AppSkeleton';

function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading, hasRole, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return <AppSkeleton />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (allowedRoles && !isAdmin() && !allowedRoles.some(r => hasRole(r))) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function DashboardWrapper() {
  const { user, hasRole, isAdmin } = useAuth();
  const isStaff = isAdmin() || hasRole('Evaluation') || hasRole('SB User') || hasRole('Certificate Manager');
  const isClient = hasRole('Client') && !isStaff;
  const hasClientData = user?.clientData || user?.clientName;
  // Show client dashboard if user has Client role OR has client data linked
  return (isClient || hasClientData) && !isStaff ? <ClientDashboard /> : <Dashboard />;
}

function ClientResourcesRoute() {
  const { type } = useParams();
  return <ClientResources type={type} />;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <AppSkeleton />;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />

      <Route path="/" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />

      <Route path="/dashboard" element={
        <ProtectedRoute>
          <AppLayout><DashboardWrapper /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/queries" element={
        <ProtectedRoute>
          <AppLayout><QueryList /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/queries/new" element={
        <ProtectedRoute allowedRoles={['Client', 'Admin', 'System Manager']}>
          <AppLayout><QueryForm /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/queries/import" element={<ProtectedRoute allowedRoles={['Client', 'Admin', 'System Manager']}><AppLayout><BulkImport /></AppLayout></ProtectedRoute>} />

      <Route path="/queries/print-bulk" element={
        <ProtectedRoute>
          <PrintBulk />
        </ProtectedRoute>
      } />

      <Route path="/queries/:name" element={
        <ProtectedRoute>
          <AppLayout><QueryForm /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/clients" element={
        <ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Evaluation', 'SB User']}>
          <AppLayout><ClientsPage /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/query-types" element={
        <ProtectedRoute>
          <AppLayout><QueryTypes /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/raw-materials" element={
        <ProtectedRoute>
          <AppLayout><RawMaterials /></AppLayout>
        </ProtectedRoute>
      } />
      <Route path="/learning" element={<ProtectedRoute><AppLayout><Learning /></AppLayout></ProtectedRoute>} />
      <Route path="/assistant" element={<ProtectedRoute><AppLayout><Chat /></AppLayout></ProtectedRoute>} />
      <Route path="/knowledge-admin" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator']}><AppLayout><KnowledgeAdmin /></AppLayout></ProtectedRoute>} />
      <Route path="/material-memory" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator']}><AppLayout><MaterialMemory /></AppLayout></ProtectedRoute>} />
      <Route path="/setup" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator']}><AppLayout><SettingsHub /></AppLayout></ProtectedRoute>} />
      <Route path="/knowledge" element={<ProtectedRoute><AppLayout><KnowledgeHub /></AppLayout></ProtectedRoute>} />
      <Route path="/email" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator', 'Evaluation', 'SB User']}><AppLayout><EmailHub /></AppLayout></ProtectedRoute>} />
      <Route path="/mailbox" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator', 'Evaluation']}><AppLayout><Mailbox /></AppLayout></ProtectedRoute>} />
      <Route path="/email-compose" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator', 'Evaluation', 'SB User']}><AppLayout><EmailCompose /></AppLayout></ProtectedRoute>} />
      <Route path="/templates" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator']}><AppLayout><PortalTemplates /></AppLayout></ProtectedRoute>} />
      <Route path="/monthly-email" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator']}><AppLayout><MonthlyEmail /></AppLayout></ProtectedRoute>} />
      <Route path="/email-log" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator']}><AppLayout><EmailLog /></AppLayout></ProtectedRoute>} />
      <Route path="/masters/:kind" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager', 'Administrator']}><AppLayout><Masters /></AppLayout></ProtectedRoute>} />
      <Route path="/references" element={<ProtectedRoute><AppLayout><References /></AppLayout></ProtectedRoute>} />
      <Route path="/resources/:type" element={<ProtectedRoute><AppLayout><ClientResourcesRoute /></AppLayout></ProtectedRoute>} />

      <Route path="/reports" element={
        <ProtectedRoute>
          <AppLayout><Reports /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/reports/print-grouped" element={
        <ProtectedRoute>
          <PrintGrouped />
        </ProtectedRoute>
      } />

      <Route path="/reports/client-report" element={
        <ProtectedRoute>
          <ClientReport />
        </ProtectedRoute>
      } />

      <Route path="/reports/print-custom" element={
        <ProtectedRoute>
          <PrintReport />
        </ProtectedRoute>
      } />

      <Route path="/queries/:name/print" element={
        <ProtectedRoute>
          <AppLayout><PrintQuery /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/settings" element={
        <ProtectedRoute>
          <AppLayout><Settings /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/messages" element={
        <ProtectedRoute>
          <AppLayout><MessagesHub /></AppLayout>
        </ProtectedRoute>
      } />

      <Route path="/ai-review" element={<ProtectedRoute allowedRoles={['Evaluation', 'SB User', 'Certificate Manager']}><AppLayout><StaffReviewPage /></AppLayout></ProtectedRoute>} />
      <Route path="/settings/ai-agent" element={<ProtectedRoute allowedRoles={['Admin', 'System Manager']}><AppLayout><ChatAgentConfig /></AppLayout></ProtectedRoute>} />

      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <ToastProvider>
            <ErrorBoundary>
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
              <AppRoutes />
            </ErrorBoundary>
          </ToastProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
