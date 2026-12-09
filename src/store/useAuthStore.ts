import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, UserRole } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  activeRole: UserRole | null;
  setAuth: (user: User, token: string) => void;
  logout: () => void;
  updateUser: (user: Partial<User>) => void;
  setActiveRole: (role: UserRole) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      activeRole: null,
      setAuth: (user, token) => set({ 
        user, 
        token, 
        isAuthenticated: true, 
        activeRole: user.role === 'superadmin' ? 'superadmin' : (user.activeRole || user.role)
      }),
      logout: () => set({ user: null, token: null, isAuthenticated: false, activeRole: null }),
      updateUser: (updatedUser) => 
        set((state) => {
          const newUser = state.user ? { ...state.user, ...updatedUser } : null;
          const approvedRoles: UserRole[] = newUser
            ? (Array.isArray(newUser.roles) && newUser.roles.length > 0
                ? newUser.roles
                : [newUser.role || 'umum'])
            : [];
          const candidateActive = updatedUser.activeRole || state.activeRole || newUser?.role || null;
          const resolvedActiveRole = newUser?.role === 'superadmin'
            ? (updatedUser.activeRole && updatedUser.activeRole !== 'umum' && approvedRoles.includes(updatedUser.activeRole)
                ? updatedUser.activeRole
                : 'superadmin')
            : (candidateActive && approvedRoles.includes(candidateActive)
                ? candidateActive
                : (newUser?.role || approvedRoles[0] || null));
          return { 
            user: newUser ? { ...newUser, activeRole: (resolvedActiveRole || newUser.role || 'umum') as UserRole } : null,
            activeRole: resolvedActiveRole
          };
        }),
      setActiveRole: (role) => set((state) => {
        if (!state.user) return state;
        const approvedRoles: UserRole[] = Array.isArray(state.user.roles) && state.user.roles.length > 0
          ? state.user.roles
          : [state.user.role || 'umum'];
        if (!approvedRoles.includes(role) && state.user.role !== role) {
          return state;
        }
        return {
          activeRole: role,
          user: { ...state.user, activeRole: role }
        };
      }),
    }),
    {
      name: 'hw-materi-auth',
    }
  )
);
