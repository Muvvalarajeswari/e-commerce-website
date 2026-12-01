import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from '../components/common/LoadingSpinner';
import Login from '../pages/Login';
import Signup from '../pages/Signup';
import ForgotPassword from '../pages/ForgotPassword';
import Chat from '../pages/Chat';
import OrderTracking from '../pages/OrderTracking';
import Products from '../pages/Products';
import Policies from '../pages/Policies';
import AdminDocuments from '../pages/AdminDocuments';
import AdminOperations from '../pages/AdminOperations';
import AdminProducts from '../pages/AdminProducts';

function DefaultRedirect() {
  const { isAuthenticated, isAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9FC]">
        <LoadingSpinner size="lg" label="Loading workspace..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={isAdmin ? '/admin/documents' : '/chat'} replace />;
}

function CustomerOnlyRoute({ children }) {
  const { isAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9FC]">
        <LoadingSpinner size="lg" label="Loading workspace..." />
      </div>
    );
  }

  if (isAdmin) {
    return <Navigate to="/admin/documents" replace />;
  }

  return children;
}

function AdminOnlyRoute({ children }) {
  const { isCustomer, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9FC]">
        <LoadingSpinner size="lg" label="Loading workspace..." />
      </div>
    );
  }

  if (isCustomer) {
    return <Navigate to="/chat" replace />;
  }

  return children;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<DefaultRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route
        path="/chat"
        element={
          <CustomerOnlyRoute>
            <Chat />
          </CustomerOnlyRoute>
        }
      />
      <Route
        path="/orders"
        element={
          <CustomerOnlyRoute>
            <OrderTracking />
          </CustomerOnlyRoute>
        }
      />
      <Route
        path="/products"
        element={
          <CustomerOnlyRoute>
            <Products />
          </CustomerOnlyRoute>
        }
      />
      <Route
        path="/policies"
        element={
          <CustomerOnlyRoute>
            <Policies />
          </CustomerOnlyRoute>
        }
      />
      <Route
        path="/admin/documents"
        element={
          <AdminOnlyRoute>
            <AdminDocuments />
          </AdminOnlyRoute>
        }
      />
      <Route
        path="/admin/products"
        element={
          <AdminOnlyRoute>
            <AdminProducts />
          </AdminOnlyRoute>
        }
      />
      <Route
        path="/admin/customers"
        element={
          <AdminOnlyRoute>
            <AdminOperations initialTab="customers" />
          </AdminOnlyRoute>
        }
      />
      <Route
        path="/admin/orders"
        element={
          <AdminOnlyRoute>
            <AdminOperations initialTab="orders" />
          </AdminOnlyRoute>
        }
      />
      <Route
        path="/admin/returns"
        element={
          <AdminOnlyRoute>
            <AdminOperations initialTab="returns" />
          </AdminOnlyRoute>
        }
      />
      <Route
        path="/admin/refunds"
        element={
          <AdminOnlyRoute>
            <AdminOperations initialTab="refunds" />
          </AdminOnlyRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
