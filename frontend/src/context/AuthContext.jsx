import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  clearAuthSession,
  getStoredRole,
  getStoredToken,
  saveAuthSession,
} from '../services/api';
import {
  getMyProfile,
  loginAdmin as loginAdminApi,
  loginCustomer as loginCustomerApi,
} from '../services/authService';

const AuthContext = createContext(null);

function decodeJwtPayload(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(() => getStoredRole());
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(true);

  const logout = useCallback(() => {
    clearAuthSession();
    setToken(null);
    setRole(null);
    setUser(null);
  }, []);

  const hydrateSession = useCallback(async () => {
    const storedToken = getStoredToken();
    if (!storedToken) {
      setLoading(false);
      return;
    }

    const payload = decodeJwtPayload(storedToken);
    if (!payload || (payload.exp && payload.exp * 1000 < Date.now())) {
      logout();
      setLoading(false);
      return;
    }

    const tokenRole = payload.role || getStoredRole() || 'customer';
    setToken(storedToken);
    setRole(tokenRole);

    if (tokenRole === 'admin') {
      setUser({
        username: payload.sub || 'admin',
        full_name: 'Administrator',
        role: 'admin',
      });
      setLoading(false);
      return;
    }

    try {
      const profile = await getMyProfile();
      setUser({ ...profile, role: 'customer' });
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  useEffect(() => {
    const handleExpired = () => {
      logout();
    };
    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, [logout]);

  const signInCustomer = async ({ identifier, password, rememberMe = true }) => {
    const data = await loginCustomerApi({ identifier, password });
    saveAuthSession(data.access_token, 'customer', rememberMe);
    setToken(data.access_token);
    setRole('customer');
    const profile = await getMyProfile();
    setUser({ ...profile, role: 'customer' });
    return profile;
  };

  const signInAdmin = async ({ identifier, password, rememberMe = true }) => {
    const data = await loginAdminApi({ identifier, password });
    saveAuthSession(data.access_token, 'admin', rememberMe);
    setToken(data.access_token);
    setRole('admin');
    const payload = decodeJwtPayload(data.access_token);
    const adminUser = {
      username: payload?.sub || identifier,
      full_name: 'Administrator',
      role: 'admin',
    };
    setUser(adminUser);
    return adminUser;
  };

  const value = {
    user,
    role,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    isCustomer: Boolean(token && role === 'customer'),
    isAdmin: Boolean(token && role === 'admin'),
    signInCustomer,
    signInAdmin,
    logout,
    refreshProfile: hydrateSession,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
