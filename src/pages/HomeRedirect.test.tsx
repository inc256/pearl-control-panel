import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "@/auth/useAuth";
import HomeRedirect from "./HomeRedirect";

vi.mock("@/auth/useAuth", () => ({
  useAuth: vi.fn(),
}));

const mockUseAuth = vi.mocked(useAuth);

describe("HomeRedirect", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/document-processing");
    mockUseAuth.mockReturnValue({
      user: { id: "user-1" } as never,
      status: "authenticated",
      roles: ["developer"],
    } as never);
  });

  it("does not redirect from a cached root route when another page is active", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/business-summary" element={<div>Business summary page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText("Business summary page")).not.toBeInTheDocument();
  });

  it("still redirects the active root route to the user's default page", () => {
    window.history.replaceState({}, "", "/");
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/business-summary" element={<div>Business summary page</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Business summary page")).toBeInTheDocument();
  });
});
