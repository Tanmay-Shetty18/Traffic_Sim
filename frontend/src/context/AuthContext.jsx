import {
  createContext,
  useContext,
  useEffect,
  useState
} from 'react';

import {
  registerUser,
  loginUser,
  getCurrentUser
} from '../api/clients';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {

    const token = localStorage.getItem('access_token');

    if (!token) {
      setLoading(false);
      return;
    }

    getCurrentUser()
      .then(({ data }) => setUser(data))
      .catch(() => {
        localStorage.removeItem('access_token');
        setUser(null);
      })
      .finally(() => setLoading(false));

  }, []);

  const login = async (email, password) => {

    const { data } = await loginUser({
      email,
      password
    });

    localStorage.setItem(
      'access_token',
      data.access_token
    );

    setUser(data.user);
  };

  const register = async (full_name, email, password) => {

    await registerUser({
      full_name,
      email,
      password
    });

    await login(email, password);
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        isAuthenticated: Boolean(user)
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}