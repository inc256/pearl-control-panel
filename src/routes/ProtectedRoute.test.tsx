import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProtectedRoute from "./ProtectedRoute";
import { useAuth } from "@/auth/useAuth";

vi.mock("@/auth/useAuth", () => ({
  useAuth: vi.fn(),
}));

const mockUseAuth = vi.mocked(useAuth);

describe("ProtectedRoute", () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({
      user: { id: "user-1" } as never,
      status: "authenticated",
      canAccess: () => false,
      roles: [],
      error: null,
      refreshRoles: vi.fn(),
      signOut: vi.fn(),
    } as never);
  });

  it("shows a no-role state instead of redirecting to the current fallback route", () => {
    render(
      <MemoryRouter initialEntries={["/contributionlist"]}>
        <Routes>
          <Route
            path="/contributionlist"
            element={
              <ProtectedRoute>
                <div>Protected content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("No access role assigned")).toBeInTheDocument();
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
  });
});
