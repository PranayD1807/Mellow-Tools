import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import Auth from "./Auth";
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

describe("Auth & auth forms", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("redirects to /dashboard when user is already logged in", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/auth" element={<Auth />} />
        <Route path="/dashboard" element={<div>Dashboard Destination</div>} />
      </Routes>,
      { route: "/auth", preloadedUser: defaultLoggedInUser }
    );

    expect(await screen.findByText("Dashboard Destination")).toBeInTheDocument();
  });

  it("toggles between LoginForm and SignupForm", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Auth />, { route: "/auth" });

    expect(screen.getByText("Welcome Back 😁!")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "SignUp" }));
    expect(screen.getByText("Create an Account 🎉")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Login" }));
    expect(screen.getByText("Welcome Back 😁!")).toBeInTheDocument();
  });

  it("submits LoginForm credentials, stores creds, and updates Redux state", async () => {
    const user = userEvent.setup();
    const aesKey = await Encryption.generateAESKey();
    const salt = Encryption.generatePasswordKeySalt();
    const derivedKey = await Encryption.getPasswordDerivedKey("Strong@123", salt, 1000);
    const encryptedAESKey = await Encryption.encryptAESKey(aesKey, derivedKey);

    const origDerived = Encryption.getPasswordDerivedKey.bind(Encryption);
    vi.spyOn(Encryption, "getPasswordDerivedKey").mockImplementation((pw, s) =>
      origDerived(pw, s, 1000)
    );

    const signinSpy = vi.spyOn(userApi, "signin").mockResolvedValue({
      status: "success",
      data: {
        status: "success",
        message: "Welcome back!",
        token: "jwt-token",
        refreshToken: "refresh-token",
        data: {
          id: "u-1",
          email: "alice@example.com",
          displayName: "Alice",
          passwordKeySalt: salt,
          encryptedAESKey,
          encryptionStatus: "MIGRATED",
          isAdmin: false,
        },
      },
    });
    const saveCredsSpy = vi.spyOn(LocalStorageHelper, "saveUserCreds");

    const { store } = renderWithProviders(<Auth />, { route: "/auth" });

    const loginButton = screen.getByRole("button", { name: "Login" });
    expect(loginButton).toBeDisabled();

    await user.type(screen.getByPlaceholderText("me@example.com"), "alice@example.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "Strong@123");

    expect(loginButton).toBeEnabled();
    await user.click(loginButton);

    await waitFor(() => {
      expect(signinSpy).toHaveBeenCalledWith({
        email: "alice@example.com",
        password: "Strong@123",
      });
    });

    await waitFor(() => {
      expect(store.getState().user.isLoggedIn).toBe(true);
      expect(store.getState().user.email).toBe("alice@example.com");
      expect(saveCredsSpy).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith("Welcome back!");
    });
  });

  it("transitions to 2FA verification when signin returns 2fa_required", async () => {
    const user = userEvent.setup();
    const aesKey = await Encryption.generateAESKey();
    const salt = Encryption.generatePasswordKeySalt();
    const derivedKey = await Encryption.getPasswordDerivedKey("Strong@123", salt, 1000);
    const encryptedAESKey = await Encryption.encryptAESKey(aesKey, derivedKey);

    const origDerived = Encryption.getPasswordDerivedKey.bind(Encryption);
    vi.spyOn(Encryption, "getPasswordDerivedKey").mockImplementation((pw, s) =>
      origDerived(pw, s, 1000)
    );

    vi.spyOn(userApi, "signin").mockResolvedValue({
      status: "2fa_required",
      data: {
        status: "2fa_required",
        message: "2FA required",
        userId: "u-2fa",
        token: "",
        refreshToken: "",
        data: {
          id: "u-2fa",
          email: "bob@example.com",
          displayName: "Bob",
          passwordKeySalt: salt,
          encryptedAESKey,
        },
      },
    });

    const validateSpy = vi.spyOn(userApi, "validate2FA").mockResolvedValue({
      status: "success",
      data: {
        status: "success",
        message: "2FA verified",
        token: "jwt-2fa",
        refreshToken: "refresh-2fa",
        data: {
          id: "u-2fa",
          email: "bob@example.com",
          displayName: "Bob",
          passwordKeySalt: salt,
          encryptedAESKey,
          encryptionStatus: "MIGRATED",
          isAdmin: false,
        },
      },
    });

    const { store } = renderWithProviders(<Auth />, { route: "/auth" });

    await user.type(screen.getByPlaceholderText("me@example.com"), "bob@example.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "Strong@123");
    await user.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByText("Two-Factor Authentication")).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText("Enter 6-digit code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify" }));

    await waitFor(() => {
      expect(validateSpy).toHaveBeenCalledWith("u-2fa", "123456");
      expect(store.getState().user.isLoggedIn).toBe(true);
      expect(toast.success).toHaveBeenCalledWith("Login successful!");
    });
  });

  it("validates password mismatch and submits SignupForm with generated E2E keys", async () => {
    const user = userEvent.setup();
    const origDerived = Encryption.getPasswordDerivedKey.bind(Encryption);
    vi.spyOn(Encryption, "getPasswordDerivedKey").mockImplementation((pw, s) =>
      origDerived(pw, s, 1000)
    );

    const signupSpy = vi.spyOn(userApi, "signup").mockResolvedValue({
      status: "success",
      data: {
        status: "success",
        message: "Account created!",
        token: "signup-jwt",
        refreshToken: "signup-refresh",
        data: {
          id: "u-new",
          email: "new@example.com",
          displayName: "New User",
          passwordKeySalt: "",
          encryptedAESKey: "",
          encryptionStatus: "MIGRATED",
          isAdmin: false,
        },
      },
    });
    vi.spyOn(LocalStorageHelper, "saveUserCreds").mockResolvedValue();

    const { store } = renderWithProviders(<Auth />, { route: "/auth" });

    await user.click(screen.getByRole("button", { name: "SignUp" }));
    const submitBtn = screen.getByRole("button", { name: "Sign Up" });
    expect(submitBtn).toBeDisabled();

    await user.type(screen.getByPlaceholderText("Your Name"), "New User");
    await user.type(screen.getByPlaceholderText("me@example.com"), "new@example.com");
    await user.type(screen.getByPlaceholderText("Enter your password"), "Strong@123");
    await user.type(screen.getByPlaceholderText("Confirm your password"), "Mismatch@123");

    expect(submitBtn).toBeEnabled();
    await user.click(submitBtn);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Passwords do not match");
    });
    expect(signupSpy).not.toHaveBeenCalled();

    const confirmInput = screen.getByPlaceholderText("Confirm your password");
    await user.clear(confirmInput);
    await user.type(confirmInput, "Strong@123");
    await user.click(submitBtn);

    await waitFor(() => {
      expect(signupSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "new@example.com",
          displayName: "New User",
          encryptedAESKey: expect.any(String),
          passwordKeySalt: expect.any(String),
        })
      );
      expect(store.getState().user.isLoggedIn).toBe(true);
    });
  });
});
