import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./AuthProvider";
import { useAuth } from "./useAuth";

const authState = vi.hoisted(() => ({
  listener: null as ((event: string, session: { user: { id: string }; access_token?: string } | null) => void) | null,
  getSession: vi.fn(),
  refreshSession: vi.fn(),
  fetchRoles: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: authState.getSession,
      refreshSession: authState.refreshSession,
      onAuthStateChange: (listener: typeof authState.listener) => {
        authState.listener = listener;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      signOut: authState.signOut,
    },
    from: () => ({
      select: () => ({
        eq: authState.fetchRoles,
      }),
    }),
    channel: () => ({
      on() {
        return this;
      },
      subscribe() {
        return this;
      },
    }),
    removeChannel: vi.fn(),
  },
}));

function AuthStatus() {
  const { status, roles, error, session } = useAuth();
  return (
    <div>
      <span>{status}</span>
      <span>{roles.join(",")}</span>
      <span>{session?.access_token}</span>
      {error && <span>{error}</span>}
    </div>
  );
}

describe("AuthProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.listener = null;
    authState.getSession.mockResolvedValue({
      data: { session: { user: { id: "user-1" } } },
      error: null,
    });
    authState.refreshSession.mockResolvedValue({
      data: { session: { user: { id: "user-1" } } },
      error: null,
    });
    authState.fetchRoles.mockResolvedValue({ data: [], error: null });
    authState.signOut.mockResolvedValue({ error: null });
  });

  it("keeps the authenticated app active when the same user is reported on tab refocus", async () => {
    await act(async () => {
      render(
        <AuthProvider>
          <AuthStatus />
        </AuthProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      authState.listener?.("SIGNED_IN", { user: { id: "user-1" } });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.getByText("authenticated")).toBeInTheDocument();
  });

  it("blocks while loading when a different user signs in", async () => {
    await act(async () => {
      render(
        <AuthProvider>
          <AuthStatus />
        </AuthProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByText("authenticated")).toBeInTheDocument();

    authState.getSession.mockImplementationOnce(() => new Promise(() => {}));

    act(() => {
      authState.listener?.("SIGNED_IN", { user: { id: "user-2" } });
    });

    expect(screen.getByText("loading")).toBeInTheDocument();
  });

  it("refreshes an unauthorized session once and retries the role query", async () => {
    authState.fetchRoles
      .mockResolvedValueOnce({
        data: null,
        error: { message: "Invalid JWT" },
        status: 401,
      })
      .mockResolvedValueOnce({
        data: [{ role: "admin" }],
        error: null,
        status: 200,
      });

    await act(async () => {
      render(
        <AuthProvider>
          <AuthStatus />
        </AuthProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(authState.refreshSession).toHaveBeenCalledOnce();
    expect(authState.fetchRoles).toHaveBeenCalledTimes(2);
    expect(screen.getByText("admin")).toBeInTheDocument();
    expect(screen.getByText("authenticated")).toBeInTheDocument();
  });

  it("updates the session when its token is refreshed without dropping roles", async () => {
    authState.fetchRoles.mockResolvedValue({ data: [{ role: "admin" }], error: null });

    await act(async () => {
      render(
        <AuthProvider>
          <AuthStatus />
        </AuthProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      authState.listener?.("TOKEN_REFRESHED", {
        user: { id: "user-1" },
        access_token: "refreshed-access-token",
      });
    });

    expect(screen.getByText("refreshed-access-token")).toBeInTheDocument();
    expect(screen.getByText("admin")).toBeInTheDocument();
    expect(screen.getByText("authenticated")).toBeInTheDocument();
  });

  it("clears the local session when an unauthorized role query cannot be refreshed", async () => {
    authState.fetchRoles.mockResolvedValue({
      data: null,
      error: { message: "Invalid JWT" },
      status: 401,
    });
    authState.refreshSession.mockResolvedValue({
      data: { session: null },
      error: { message: "Refresh token expired" },
    });

    await act(async () => {
      render(
        <AuthProvider>
          <AuthStatus />
        </AuthProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(authState.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(screen.getByText("unauthenticated")).toBeInTheDocument();
  });
});
