"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { apiFetch } from "@/lib/apiClient";
import type { AdminUserDto } from "@/types/crm";

interface AuthContextValue {
  user: AdminUserDto | null;
  loading: boolean;
  isSuperAdmin: boolean;
  hasPermission: (permission: string) => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  isSuperAdmin: true,
  hasPermission: () => true,
  refreshUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<AdminUserDto | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (pathname === "/login") {
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch("admin/auth/me");
      if (res.ok) {
        const data: AdminUserDto = await res.json();
        setUser(data);
        if (typeof window !== "undefined") {
          localStorage.setItem("username", data.username);
          localStorage.setItem("role", data.role);
        }
      }
    } catch {
      // Fall back gracefully if session is still initializing
    } finally {
      setLoading(false);
    }
  }, [pathname]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshUser();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshUser]);

  const isSuperAdmin = !user || user.role === "SUPER_ADMIN";

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return true; // Keep existing SUPER_ADMIN UX during initial hydration
      if (user.role === "SUPER_ADMIN") return true;
      return user.permissions?.includes(permission) ?? false;
    },
    [user]
  );

  return (
    <AuthContext.Provider value={{ user, loading, isSuperAdmin, hasPermission, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
