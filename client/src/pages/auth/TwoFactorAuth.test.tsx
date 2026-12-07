import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import TwoFactorAuth from "./TwoFactorAuth";
import userApi from "@/api/modules/user.api";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("TwoFactorAuth page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("redirects to /auth when user is logged out", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/2fa" element={<TwoFactorAuth />} />
        <Route path="/auth" element={<div>Auth Redirect</div>} />
      </Routes>,
      { route: "/2fa" }
    );

    expect(await screen.findByText("Auth Redirect")).toBeInTheDocument();
  });

  it("renders disabled 2FA state and opens setup modal on Enable click", async () => {
    const user = userEvent.setup();
    vi.spyOn(userApi, "getInfo").mockResolvedValue({
      status: "success",
      data: {
        status: "success",
        data: {
          id: "u1",
          email: "test@example.com",
          displayName: "Test User",
          passwordKeySalt: "salt",
          encryptedAESKey: "enc",
          isTwoFactorEnabled: false,
        },
      },
    });
    const genSpy = vi.spyOn(userApi, "generate2FA").mockResolvedValue({
      status: "success",
      data: {
        status: "success",
        data: { secret: "SECRET123", qrCode: "data:image/png;base64,abc" },
      },
    });

    renderWithProviders(<TwoFactorAuth />, {
      route: "/2fa",
      preloadedUser: defaultLoggedInUser,
    });

    expect(await screen.findByText("Not Enabled")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /enable two-factor auth/i }));

    await waitFor(() => {
      expect(genSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("renders active 2FA state and disables 2FA after confirmation", async () => {
    const user = userEvent.setup();
    const getInfoSpy = vi
      .spyOn(userApi, "getInfo")
      .mockResolvedValueOnce({
        status: "success",
        data: {
          status: "success",
          data: {
            id: "u1",
            email: "test@example.com",
            displayName: "Test User",
            passwordKeySalt: "salt",
            encryptedAESKey: "enc",
            isTwoFactorEnabled: true,
          },
        },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: {
          status: "success",
          data: {
            id: "u1",
            email: "test@example.com",
            displayName: "Test User",
            passwordKeySalt: "salt",
            encryptedAESKey: "enc",
            isTwoFactorEnabled: false,
          },
        },
      });
    const disableSpy = vi.spyOn(userApi, "disable2FA").mockResolvedValue({
      status: "success",
      data: { status: "success", message: "Disabled" },
    });

    renderWithProviders(<TwoFactorAuth />, {
      route: "/2fa",
      preloadedUser: defaultLoggedInUser,
    });

    expect(await screen.findByText("Active")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /disable two-factor auth/i }));
    await user.click(await screen.findByRole("button", { name: /yes, disable security/i }));

    await waitFor(() => {
      expect(disableSpy).toHaveBeenCalledTimes(1);
      expect(getInfoSpy).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText("Not Enabled")).toBeInTheDocument();
  });
});
