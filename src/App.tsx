import { lazy, Suspense } from 'react';
import { AuthProvider } from './context/AuthProvider';
import { PageSkeleton } from './components/ui/PageSkeleton';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { WorkspaceProvider } from './context/WorkspaceProvider';
import { useAuth } from './hooks/useAuth';
import { AppLayout } from './components/layout/AppLayout';
const Login = lazy(() => import('./pages/Login').then(module => ({ default: module.Login })));
const Dashboard = lazy(() => import('./pages/Dashboard').then(module => ({ default: module.Dashboard })));
const Invoices = lazy(() => import('./pages/Invoices').then(module => ({ default: module.Invoices })));
const CreateInvoice = lazy(() => import('./pages/CreateInvoice').then(module => ({ default: module.CreateInvoice })));
const Expenses = lazy(() => import('./pages/Expenses').then(module => ({ default: module.Expenses })));
const GSTSummary = lazy(() => import('./pages/GSTSummary').then(module => ({ default: module.GSTSummary })));
const GSTFiling = lazy(() => import('./pages/GSTFiling').then(module => ({ default: module.GSTFiling })));
const Clients = lazy(() => import('./pages/Clients').then(module => ({ default: module.Clients })));
const Settings = lazy(() => import('./pages/Settings').then(module => ({ default: module.Settings })));
const Receivables = lazy(() => import('./pages/Receivables'));
const CashFlow = lazy(() => import('./pages/CashFlow').then(module => ({ default: module.CashFlow })));
const CashFlowAnalysis = lazy(() => import('./pages/CashFlowAnalysis').then(module => ({ default: module.CashFlowAnalysis })));
const Quotations = lazy(() => import('./pages/Quotations').then(module => ({ default: module.Quotations })));
const CreateQuotation = lazy(() => import('./pages/CreateQuotation').then(module => ({ default: module.CreateQuotation })));
const ProformaInvoices = lazy(() => import('./pages/ProformaInvoices').then(module => ({ default: module.ProformaInvoices })));
const CreateProforma = lazy(() => import('./pages/CreateProforma').then(module => ({ default: module.CreateProforma })));
const PaymentReceipts = lazy(() => import('./pages/PaymentReceipts').then(module => ({ default: module.PaymentReceipts })));
const CreateReceipt = lazy(() => import('./pages/CreateReceipt').then(module => ({ default: module.CreateReceipt })));
const SectionHub = lazy(() => import('./pages/SectionHub').then(module => ({ default: module.SectionHub })));
const ClientDetail = lazy(() => import('./pages/ClientDetail').then(module => ({ default: module.ClientDetail })));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail').then(module => ({ default: module.ProjectDetail })));

function AppRoutes() {
  const { user, profile, signOut, loading } = useAuth();

  if (loading) return <PageSkeleton />;

  const userName = profile?.full_name || user?.email || 'User';

  return (
    <Suspense fallback={<PageSkeleton />}><Routes>
      <Route
        path="/login"
        element={user ? <Navigate to="/" replace /> : <Login />}
      />
      <Route
        element={
          user ? (
            <AppLayout onSignOut={signOut} userName={userName} />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/sales" element={<SectionHub section="sales" />} />
        <Route path="/finance" element={<SectionHub section="finance" />} />
        <Route path="/gst" element={<SectionHub section="gst" />} />
        <Route path="/invoices" element={<Invoices />} />
        <Route path="/invoices/new" element={<CreateInvoice />} />
        <Route path="/invoices/:id/edit" element={<CreateInvoice />} />
        <Route path="/expenses" element={<Expenses />} />
        <Route path="/gst-summary" element={<GSTSummary />} />
        <Route path="/gst-filing" element={<GSTFiling />} />
        <Route path="/clients" element={<Clients />} />
        <Route path="/clients/:clientId" element={<ClientDetail />} />
        <Route path="/projects/:projectId" element={<ProjectDetail />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/receivables" element={<Receivables />} />
        <Route path="/cash-flow" element={<CashFlow />} />
        <Route path="/cash-flow-analysis" element={<CashFlowAnalysis />} />
        <Route path="/quotations" element={<Quotations />} />
        <Route path="/quotations/new" element={<CreateQuotation />} />
        <Route path="/quotations/:id/edit" element={<CreateQuotation />} />
        <Route path="/proforma" element={<ProformaInvoices />} />
        <Route path="/proforma/new" element={<CreateProforma />} />
        <Route path="/proforma/:id/edit" element={<CreateProforma />} />
        <Route path="/receipts" element={<PaymentReceipts />} />
        <Route path="/receipts/new" element={<CreateReceipt />} />
        <Route path="/receipts/:id/edit" element={<CreateReceipt />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider><WorkspaceProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </WorkspaceProvider></AuthProvider>
  );
}
