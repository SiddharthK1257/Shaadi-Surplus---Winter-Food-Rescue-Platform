import { createContext, useContext } from 'react';
import { useAuth } from './AuthContext';

const UserContext = createContext(null);

export const UserContextProvider = ({ children }) => {
  const { user, loading } = useAuth();

  return (
    <UserContext.Provider value={{ user, role: user?.role || null, loading }}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => useContext(UserContext);
