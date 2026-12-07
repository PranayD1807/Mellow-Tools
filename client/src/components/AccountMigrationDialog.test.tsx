import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AccountMigrationDialog from "./AccountMigrationDialog";
import userApi from "@/api/modules/user.api";
import Encryption from "@/helper/encryption.helper";
import { LocalStorageHelper } from "@/helper/localStorage.helper";
import LocalStorageConstants from "@/constants/localStorage.constants";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";
import { toast } from "react-toastify";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

describe("AccountMigrationDialog", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("stays closed for already migrated users", () => {
    renderWithProviders(<AccountMigrationDialog />, {
      preloadedUser: { ...defaultLoggedInUser, encryptionStatus: "MIGRATED" },
    });

    expect(screen.queryByText(/Important Security Update/i)).not.toBeInTheDocument();
  });

  it("opens for unencrypted users, runs E2E migration, persists keys, and updates Redux state", async () => {
    const user = userEvent.setup();
    localStorage.setItem(LocalStorageConstants.JWT_TOKEN, "jwt-1");
    localStorage.setItem(LocalStorageConstants.REFRESH_TOKEN, "ref-1");

    const origDerived = Encryption.getPasswordDerivedKey.bind(Encryption);
    vi.spyOn(Encryption, "getPasswordDerivedKey").mockImplementation((pw, s) =>
      origDerived(pw, s, 1000)
    );

    const migrateSpy = vi.spyOn(userApi, "migrateEncryption").mockResolvedValue({
      status: "success",
      data: {
        status: "success",
        message: "Migrated",
      },
    });
    const saveCredsSpy = vi.spyOn(LocalStorageHelper, "saveUserCreds");

    const { store } = renderWithProviders(<AccountMigrationDialog />, {
      preloadedUser: { ...defaultLoggedInUser, encryptionStatus: "UNENCRYPTED" },
    });

    expect(await screen.findByText(/Important Security Update/i)).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText("Enter your password"), "MyPass@123");
    await user.click(screen.getByRole("button", { name: "Finish Setup" }));

    await waitFor(() => {
      expect(migrateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          password: "MyPass@123",
          encryptedAESKey: expect.any(String),
          passwordKeySalt: expect.any(String),
        })
      );
      expect(saveCredsSpy).toHaveBeenCalledTimes(1);
      expect(store.getState().user.encryptionStatus).toBe("MIGRATED");
      expect(toast.success).toHaveBeenCalledWith(
        "Security update complete! Your account is now E2E encrypted."
      );
    });
  });
});
