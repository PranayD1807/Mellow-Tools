import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import UpdatePassword from "./UpdatePassword";
import userApi from "@/api/modules/user.api";
import Encryption from "@/helper/encryption.helper";
import { LocalStorageHelper } from "@/helper/localStorage.helper";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";
import { toast } from "react-toastify";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("UpdatePassword page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("redirects to /auth when user is logged out", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/update-password" element={<UpdatePassword />} />
        <Route path="/auth" element={<div>Auth Page</div>} />
      </Routes>,
      { route: "/update-password" }
    );

    expect(await screen.findByText("Auth Page")).toBeInTheDocument();
  });

  it("re-encrypts AES key, submits password update, and navigates to /dashboard", async () => {
    const user = userEvent.setup();
    const aesKey = await Encryption.generateAESKey();
    vi.spyOn(LocalStorageHelper, "getAESKey").mockResolvedValue(aesKey);

    const origDerived = Encryption.getPasswordDerivedKey.bind(Encryption);
    vi.spyOn(Encryption, "getPasswordDerivedKey").mockImplementation((pw, s) =>
      origDerived(pw, s, 1000)
    );

    const updateSpy = vi.spyOn(userApi, "passwordUpdate").mockResolvedValue({
      status: "success",
      data: { status: "success", message: "Password updated successfully!" },
    });

    renderWithProviders(
      <Routes>
        <Route path="/update-password" element={<UpdatePassword />} />
        <Route path="/dashboard" element={<div>Dashboard Page</div>} />
      </Routes>,
      { route: "/update-password", preloadedUser: defaultLoggedInUser }
    );

    expect(screen.getByText(/Update Password/i, { selector: "h2" })).toBeInTheDocument();

    const submitBtn = screen.getByTestId("update-password-submit");
    expect(submitBtn).toBeDisabled();

    await user.type(screen.getByTestId("current-password-input"), "OldPass@123");
    await user.type(screen.getByTestId("new-password-input"), "NewPass@123");
    await user.type(screen.getByTestId("confirm-new-password-input"), "NewPass@123");

    expect(submitBtn).toBeEnabled();
    await user.click(submitBtn);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          password: "OldPass@123",
          newPassword: "NewPass@123",
          confirmNewPassword: "NewPass@123",
          encryptedAESKey: expect.any(String),
          passwordKeySalt: expect.any(String),
        })
      );
    });

    expect(await screen.findByText("Dashboard Page")).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith("Password updated successfully!");
  });
});
