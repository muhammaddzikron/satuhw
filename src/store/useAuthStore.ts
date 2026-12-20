import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User, UserRole } from '../types';
import { isAdminPortalUser } from '../utils/authRoles';

export interface AdminImpersonatorSnapshot {
  user: User;
  token: string | null;
  activeRole: UserRole | null;
  returnTo: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  activeRole: UserRole | null;
  adminImpersonator: AdminImpersonatorSnapshot | null;
  setAuth: (user: User, token: string) => void;
  logout: () => void;
  updateUser: (user: Partial<User>) => void;
  setActiveRole: (role: UserRole) => void;
  enterMemberPreview: (member: User, returnTo?: string) => boolean;
  exitMemberPreview: () => string | null;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      activeRole: null,
      adminImpersonator: null,
      setAuth: (user, token) =>
        set({
          user,
          token,
          isAuthenticated: true,
          activeRole: user.role === 'superadmin' ? 'superadmin' : (user.activeRole || user.role),
          adminImpersonator: null,
        }),
      logout: () =>
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          activeRole: null,
          adminImpersonator: null,
        }),
      updateUser: (updatedUser) =>
        set((state) => {
          const newUser = state.user ? { ...state.user, ...updatedUser } : null;
          const approvedRoles: UserRole[] = newUser
            ? Array.isArray(newUser.roles) && newUser.roles.length > 0
              ? newUser.roles
              : [newUser.role || 'umum']
            : [];
          const candidateActive = updatedUser.activeRole || state.activeRole || newUser?.role || null;
          const resolvedActiveRole =
            newUser?.role === 'superadmin'
              ? updatedUser.activeRole &&
                updatedUser.activeRole !== 'umum' &&
                approvedRoles.includes(updatedUser.activeRole)
                ? updatedUser.activeRole
                : 'superadmin'
              : candidateActive && approvedRoles.includes(candidateActive)
                ? candidateActive
                : newUser?.role || approvedRoles[0] || null;
          return {
            user: newUser
              ? { ...newUser, activeRole: (resolvedActiveRole || newUser.role || 'umum') as UserRole }
              : null,
            activeRole: resolvedActiveRole,
          };
        }),
      setActiveRole: (role) =>
        set((state) => {
          if (!state.user) return state;
          const approvedRoles: UserRole[] =
            Array.isArray(state.user.roles) && state.user.roles.length > 0
              ? state.user.roles
              : [state.user.role || 'umum'];
          if (!approvedRoles.includes(role) && state.user.role !== role) {
            return state;
          }
          return {
            activeRole: role,
            user: { ...state.user, activeRole: role },
          };
        }),
      enterMemberPreview: (member, returnTo = '/admin') => {
        const state = get();
        // Strictly restrict member dashboard preview mode to verified Admin portal users
        const authorizedAdmin =
          state.adminImpersonator?.user || (state.isAuthenticated && isAdminPortalUser(state.user) ? state.user : null);
        if (!authorizedAdmin || !isAdminPortalUser(authorizedAdmin)) {
          return false;
        }
        if (!member || !member.id) {
          return false;
        }

        const safeMember = { ...member } as User & Record<string, unknown>;
        delete safeMember.password;

        const memberRoles: UserRole[] =
          Array.isArray(safeMember.roles) && safeMember.roles.length > 0
            ? (safeMember.roles as UserRole[])
            : [(safeMember.role || 'umum') as UserRole];

        const preferredMemberRole =
          memberRoles.find(
            (r) =>
              !['superadmin', 'admin', 'diklat', 'admin_diklat', 'admin_pandu', 'admin_bendahara'].includes(
                String(r || '').toLowerCase()
              )
          ) ||
          safeMember.activeRole ||
          safeMember.role ||
          memberRoles[0] ||
          'umum';

        const impersonator: AdminImpersonatorSnapshot = state.adminImpersonator || {
          user: state.user!,
          token: state.token,
          activeRole: state.activeRole,
          returnTo: returnTo.startsWith('/admin') ? returnTo : '/admin',
        };

        set({
          adminImpersonator: impersonator,
          user: {
            ...safeMember,
            roles: memberRoles,
            activeRole: preferredMemberRole as UserRole,
          },
          token: 'member-preview-session',
          isAuthenticated: true,
          activeRole: preferredMemberRole as UserRole,
        });
        return true;
      },
      exitMemberPreview: () => {
        const state = get();
        const imp = state.adminImpersonator;
        if (!imp) return null;
        set({
          user: imp.user,
          token: imp.token,
          activeRole: imp.activeRole,
          isAuthenticated: true,
          adminImpersonator: null,
        });
        return imp.returnTo || '/admin';
      },
    }),
    {
      name: 'hw-materi-auth',
    }
  )
);
