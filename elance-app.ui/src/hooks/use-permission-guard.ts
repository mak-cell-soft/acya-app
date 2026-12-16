import { useCallback } from 'react';
import { useAuthStore } from '@/store/use-auth-store';
import { PermissionModuleKey, PermissionActionKey } from '@/types/permissions';

export function usePermissionGuard() {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  // Centralized administrative role check (fail-closed when unauthenticated or loading)
  const isAdmin =
    Boolean(isAuthenticated && user) &&
    (user?.role === 'SuperAdmin' ||
      user?.role === '10' ||
      user?.role === 'Admin' ||
      user?.role === '20');

  // Helper to find module permissions case-insensitively
  const getModulePerms = useCallback((module: string) => {
    if (!user?.permissions) return null;
    const permsRecord = user.permissions as Record<string, any>;
    if (permsRecord[module]) return permsRecord[module];
    const key = Object.keys(permsRecord).find(k => k.toLowerCase() === module.toLowerCase());
    return key ? permsRecord[key] : null;
  }, [user]);

  // Helper to find action value case-insensitively
  const getActionValue = useCallback((perms: any, action: string) => {
    if (!perms) return undefined;
    if (perms[action] !== undefined) return perms[action];
    const key = Object.keys(perms).find(k => k.toLowerCase() === action.toLowerCase());
    return key ? perms[key] : undefined;
  }, []);

  // Helper to evaluate truthiness strictly but safely
  const isTruthy = useCallback((val: any) => val === true || val === 'true' || val === 'True' || val === 1, []);

  const hasPermission = useCallback((module: PermissionModuleKey, action: PermissionActionKey): boolean => {
    // WHY: If tenant does not subscribe to Chantier or Production module, deny permission regardless of user role
    if (module === 'chantier' && !user?.isManagingConstructions) {
      return false;
    }
    if (module === 'production' && !user?.isManagingProduction) {
      return false;
    }

    if (user?.role === 'SuperAdmin' || user?.role === '10') return true;
    if (user?.role === 'Admin' || user?.role === '20') return true;

    const perms = getModulePerms(module);
    if (perms) {
      const val = getActionValue(perms, action);
      if (val !== undefined) return isTruthy(val);
      return false;
    }

    // If explicit permissions map exists for user, but this module is not in it:
    if (user?.permissions && Object.keys(user.permissions).length > 0) {
      return false;
    }

    if (action === 'canRead') return true;

    return false;
  }, [user?.role, user?.permissions, user?.isManagingConstructions, user?.isManagingProduction, getModulePerms, getActionValue, isTruthy]);

  const hasAnyPermission = useCallback((module: PermissionModuleKey): boolean => {
    // WHY: If tenant does not subscribe to Chantier or Production module, deny permission regardless of user role
    if (module === 'chantier' && !user?.isManagingConstructions) {
      return false;
    }
    if (module === 'production' && !user?.isManagingProduction) {
      return false;
    }

    if (user?.role === 'SuperAdmin' || user?.role === '10') return true;
    if (user?.role === 'Admin' || user?.role === '20') return true;

    const perms = getModulePerms(module);
    if (perms) {
      if (Object.keys(perms).length === 0) return false;
      return Object.values(perms).some(isTruthy);
    }

    // If explicit permissions map exists for user, but this module is not in it:
    if (user?.permissions && Object.keys(user.permissions).length > 0) {
      return false;
    }

    return true; // Fallback if no explicit permissions exist
  }, [user?.role, user?.permissions, user?.isManagingConstructions, user?.isManagingProduction, getModulePerms, isTruthy]);

  return { hasPermission, hasAnyPermission, isAdmin };
}
