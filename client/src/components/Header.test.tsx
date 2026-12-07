import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import Header from "./Header";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";

describe("Header component", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders logo and navigates back from tool routes to /dashboard", async () => {
    const user = userEvent.setup();

    renderWithProviders(
      <Routes>
        <Route path="/notes" element={<Header />} />
        <Route path="/dashboard" element={<div>Dashboard Home</div>} />
      </Routes>,
      { route: "/notes", preloadedUser: defaultLoggedInUser }
    );

    expect(screen.getByText("Mellow Tools")).toBeInTheDocument();
    const buttons = screen.getAllByRole("button");
    // First button is back IconButton on /notes
    await user.click(buttons[0]);

    expect(await screen.findByText("Dashboard Home")).toBeInTheDocument();
  });

  it("logs out user from desktop or mobile menu", async () => {
    const user = userEvent.setup();

    const { store } = renderWithProviders(<Header />, {
      route: "/dashboard",
      preloadedUser: defaultLoggedInUser,
    });

    // In jsdom matchMedia defaults to false -> useBreakpointValue({ base: true, md: false }) returns true (mobile menu)
    const buttons = screen.getAllByRole("button");
    await user.click(buttons[buttons.length - 1]);

    const logoutItem = await screen.findByText("Logout");
    await user.click(logoutItem);

    expect(store.getState().user.isLoggedIn).toBe(false);
  });
});
