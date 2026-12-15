import React, { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { AuthContext } from "./AuthContext";
import type { AuthContextValue, AuthProviderProps, User } from "./types";
import type { Session, AuthChangeEvent } from "@supabase/supabase-js";
import type { AppRole } from "@/types/roles";
import { getSidebarItems as getSidebarItemsImpl, hasAnyRole as hasAnyRoleImpl, canAccess as canAccessImpl, normalizeRoles } from "@/lib/rbac";

const SYNC_CHANNEL = "rbac-sync";
const SYNC_STORAGE_KEY = "rbac:last-updated";
const REMEMBER_ME_KEY = "remember_me";

class UnauthorizedRoleQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnauthorizedRoleQueryError";
  }
}

const normalizeAuthRoles = (value: AppRole[] | AppRole | string | null | undefined): AppRole[] => {
  if (!value) {
    return [];
  }

  return (Array.isArray(value) ? value : [value]).filter(Boolean) as AppRole[];
};

async function fetchUserRoles(userId: string): Promise<{ roles: AppRole[]; session: Session | null }> {
  let result = await supabase.from("user_roles").select("role").eq("user_id", userId);
  let refreshedSession: Session | null = null;

  if (result.status === 401) {
    const refreshResult = await supabase.auth.refreshSession();
    if (
      refreshResult.error ||
      !refreshResult.data.session ||
      refreshResult.data.session.user.id !== userId
    ) {
      throw new UnauthorizedRoleQueryError(
        refreshResult.error?.message ?? result.error?.message ?? "The session could not be verified.",
      );
    }

    refreshedSession = refreshResult.data.session;
    result = await supabase.from("user_roles").select("role").eq("user_id", userId);
  }

  if (result.status === 401) {
    throw new UnauthorizedRoleQueryError(result.error?.message ?? "The session could not be verified.");
  }
  if (result.error) {
    throw result.error;
  }
  if (!result.data) {
    throw new Error("The user roles query returned no data.");
  }

  return {
    roles: normalizeRoles(result.data.map((item) => item.role)),
    session: refreshedSession,
  };
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  // isLoading now ONLY reflects the initial app load — it blocks the UI.
  const [isLoading, setIsLoading] = useState(true);
  // isRefreshing reflects background revalidation (focus, token refresh, etc.)
  // and never unmounts children.
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const userIdRef = useRef<string | null>(null);
  const status: "loading" | "authenticated" | "unauthenticated" = isLoading ? "loading" : user ? "authenticated" : "unauthenticated";

  const clearInvalidSession = useCallback(async () => {
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) {
        console.error("Failed to clear the invalid local session:", signOutError);
      }
    } catch (signOutError) {
      console.error("Failed to clear the invalid local session:", signOutError);
    }

    userIdRef.current = null;
    setUser(null);
    setSession(null);
    setRoles([]);
    setError("Your session could not be verified. Please sign in again.");
  }, []);

  // `background` = true means "don't touch isLoading, this is a silent revalidation"
  const load = useCallback(async (background = false) => {
    const requestId = ++requestIdRef.current;

    if (background) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const shouldRestoreSession = (() => {
        try {
          return localStorage.getItem(REMEMBER_ME_KEY) !== "false";
        } catch {
          return true;
        }
      })();

      const { data, error } = await supabase.auth.getSession();

      if (error || !data?.session?.user || !shouldRestoreSession) {
        if (!mountedRef.current || requestIdRef.current !== requestId) return;
        if (!shouldRestoreSession) {
          try {
            await supabase.auth.signOut({ scope: "local" });
          } catch {
            // ignore — session may already be cleared
          }
        }
        userIdRef.current = null;
        setUser(null);
        setRoles([]);
        setSession(null);
        return;
      }

      const sessionUser = { ...data.session.user, roles: [] as AppRole[] } as User;
      userIdRef.current = data.session.user.id;
      setUser(sessionUser);
      setSession(data.session);

      try {
        const roleResult = await fetchUserRoles(data.session.user.id);
        if (!mountedRef.current || requestIdRef.current !== requestId) return;
        const activeSession = roleResult.session ?? data.session;
        setSession(activeSession);
        setRoles(roleResult.roles);
        setUser({ ...activeSession.user, roles: roleResult.roles } as User);
      } catch (roleError) {
        console.error("Failed to fetch user roles:", roleError);
        if (!mountedRef.current || requestIdRef.current !== requestId) return;
        if (roleError instanceof UnauthorizedRoleQueryError) {
          await clearInvalidSession();
          return;
        }
        setRoles([]);
        setUser({ ...data.session.user, roles: [] as AppRole[] } as User);
        setError(roleError instanceof Error ? roleError.message : "Failed to load user roles.");
      }

      try {
        localStorage.setItem(SYNC_STORAGE_KEY, String(Date.now()));
      } catch {
        // ignore private browsing / storage disabled
      }
      channelRef.current?.postMessage({ type: "rbac-updated" });
    } catch (unexpectedError) {
      if (!mountedRef.current || requestIdRef.current !== requestId) return;
      console.error("Failed to load session:", unexpectedError);
      userIdRef.current = null;
      setUser(null);
      setSession(null);
      setRoles([]);
      setError((unexpectedError as Error)?.message ?? "Failed to load user");
    } finally {
      if (mountedRef.current && requestIdRef.current === requestId) {
        if (background) {
          setIsRefreshing(false);
        } else {
          setIsLoading(false);
        }
        setIsInitialized(true);
      }
    }
  }, [clearInvalidSession]);

  // Only block the UI while the signed-in identity is changing.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, nextSession) => {
      // The first INITIAL_SESSION event is handled by the explicit initial load below.
      // Loading it again can race the blocking request and leave isLoading stuck.
      if (event === "INITIAL_SESSION") {
        return;
      }

      if (event === "SIGNED_OUT") {
        load(false);
      } else if (event === "TOKEN_REFRESHED" && nextSession) {
        if (nextSession.user.id !== userIdRef.current) {
          load(false);
          return;
        }

        setSession(nextSession);
        setUser((currentUser) => currentUser?.id === nextSession.user.id
          ? { ...nextSession.user, roles: currentUser.roles ?? [] } as User
          : currentUser);
        setError(null);
      } else if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        // Supabase may emit SIGNED_IN on tab restore, even for the same user.
        const isSameUser = nextSession?.user.id === userIdRef.current;
        load(isSameUser);
      }
    });

    return () => data.subscription.unsubscribe();
  }, [load]);

  useEffect(() => {
    mountedRef.current = true;
    load(false); // initial load — this one is allowed to block
    return () => {
      mountedRef.current = false;
    };
  }, [load]);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const bc = new BroadcastChannel(SYNC_CHANNEL);
    channelRef.current = bc;
    bc.onmessage = (evt) => {
      if (evt.data?.type === "rbac-updated") {
        load(true); // background — roles changed in another tab, don't unmount
      }
    };
    return () => {
      bc.close();
      channelRef.current = null;
    };
  }, [load]);

  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === SYNC_STORAGE_KEY) {
        load(true); // background sync from another tab
      }
    }

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [load]);

  // 🔹 Auth actions
  const signIn = async (email: string, password: string, rememberMe = true) => {
    setIsLoading(true);
    setError(null);

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setIsLoading(false);
      setError(error.message);
      return { error: error.message };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("approval_status")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (profileError) {
      const { error: fallbackError } = await supabase
        .from("profiles")
        .select("user_id")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (fallbackError) console.error("Unable to verify account approval status:", fallbackError);
    }

    if (!profileError && profile && (profile.approval_status === "pending" || profile.approval_status === "rejected")) {
      await supabase.auth.signOut();
      setIsLoading(false);
      const approvalMessage = profile.approval_status === "rejected"
        ? "Your account was disapproved. Contact a Secretary or Developer."
        : "Your account is awaiting approval from a Secretary or Developer.";
      setError(approvalMessage);
      return { error: approvalMessage };
    }

    try {
      localStorage.setItem(REMEMBER_ME_KEY, String(rememberMe));
    } catch {
      // ignore private browsing / storage disabled
    }

    await load(false);
    return { error: null };
  };

  const signUp = async (email: string, password: string, displayName: string, role: AppRole) => {
    setError(null);

    const normalizedDisplayName = displayName.trim();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: normalizedDisplayName,
          role,
        },
      },
    });

    if (error) {
      setError(error.message);
      return { error: error.message };
    }

    // Profile and role rows are created server-side by the auth trigger using
    // raw_user_meta_data, so client-side inserts are blocked by RLS.
    return { error: null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    userIdRef.current = null;
    setUser(null);
    setSession(null);
    setRoles([]);
    setError(null);
  };

  const refreshRoles = useCallback(async () => {
    if (!user) {
      setRoles([]);
      return;
    }

    try {
      const roleResult = await fetchUserRoles(user.id);
      if (roleResult.session) {
        setSession(roleResult.session);
        setUser({ ...roleResult.session.user, roles: roleResult.roles } as User);
      } else {
        setUser((currentUser) => currentUser?.id === user.id
          ? { ...currentUser, roles: roleResult.roles }
          : currentUser);
      }
      setRoles(roleResult.roles);
      setError(null);
    } catch (roleError) {
      console.error("Failed to refresh user roles:", roleError);
      if (roleError instanceof UnauthorizedRoleQueryError) {
        await clearInvalidSession();
        return;
      }
      setError(roleError instanceof Error ? roleError.message : "Failed to refresh user roles.");
    }
  }, [clearInvalidSession, user]);

  useEffect(() => {
    if (!user?.id) {
      return;
    }

    const channel = supabase
      .channel(`user_roles_${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_roles",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          refreshRoles();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refreshRoles, user?.id]);

  // 🔹 Context value
  const value: AuthContextValue = {
    user,
    session,
    roles,
    status,
    loading: isLoading,
    isLoading,
    isRefreshing,
    isAuthenticated: !!user,
    error,
    signIn,
    signUp,
    signOut,
    refreshUser: () => load(true),
    refreshSession: () => load(true),
    refreshRoles,
    refreshRole: refreshRoles,
    getSidebarItems: () => getSidebarItemsImpl(roles),
    hasAnyRole: (requiredRoles) => hasAnyRoleImpl(roles, requiredRoles),
    normalizeRoles: normalizeAuthRoles,
    canAccess: (path) => canAccessImpl(roles, path),
  };

  // Only the very first load blocks the UI. Every later revalidation
  // (focus, token refresh, cross-tab sync) happens silently in the
  // background and never unmounts `children`.
  if (!isInitialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Loading your workspace…</p>
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}