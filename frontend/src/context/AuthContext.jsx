import { useCallback, useEffect, useState } from 'react';
import { AuthContext } from './authContextValue';
import { authApi, getStoredApiKey, setStoredApiKey } from '../services/api';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;
    authApi
      .me()
      .then((me) => {
        if (active) setUser(me);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setInitializing(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (identifier, password) => {
    setStoredApiKey('');
    const res = await authApi.login(identifier, password);
    const me = await authApi.me().catch(() => ({ username: res.username, role: 'administrator' }));
    setUser(me);
    return me;
  }, []);

  const signup = useCallback(async (username, email, password) => {
    setStoredApiKey('');
    const res = await authApi.signup(username, email, password);
    const me = { username: res.username, role: res.role || 'administrator' };
    setUser(me);
    return me;
  }, []);

  const loginWithApiKey = useCallback(async (apiKey) => {
    const trimmed = (apiKey || '').trim();
    if (!trimmed) throw new Error('API key is required');
    const me = await authApi.me(trimmed);
    setStoredApiKey(trimmed);
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    const hadKey = Boolean(getStoredApiKey());
    setStoredApiKey('');
    if (!hadKey) {
      await authApi.logout().catch(() => {});
    }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        initializing,
        login,
        signup,
        loginWithApiKey,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
