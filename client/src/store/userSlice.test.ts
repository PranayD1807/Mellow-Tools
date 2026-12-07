import { beforeEach, describe, expect, it, vi } from "vitest";
import LocalStorageConstants from "@/constants/localStorage.constants";

describe("userSlice", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("initializes as logged out when localStorage has no persisted user", async () => {
    const { default: reducer } = await import("./userSlice");
    const state = reducer(undefined, { type: "@@INIT" });

    expect(state).toEqual({
      isLoggedIn: false,
      displayName: null,
      email: null,
      userId: null,
      encryptionStatus: null,
      isAdmin: false,
    });
  });

  it("hydrates initial state from persisted localStorage user", async () => {
    localStorage.setItem(
      LocalStorageConstants.USER,
      JSON.stringify({
        displayName: "Jane Doe",
        email: "jane@example.com",
        userId: "user-99",
        encryptionStatus: "MIGRATED",
        isAdmin: true,
      })
    );

    const { default: reducer } = await import("./userSlice");
    const state = reducer(undefined, { type: "@@INIT" });

    expect(state).toEqual({
      isLoggedIn: true,
      displayName: "Jane Doe",
      email: "jane@example.com",
      userId: "user-99",
      encryptionStatus: "MIGRATED",
      isAdmin: true,
    });
  });

  it("handles login and logout actions and syncs with localStorage", async () => {
    const { default: reducer, login, logout } = await import("./userSlice");

    const loggedInState = reducer(
      undefined,
      login({
        displayName: "Alice",
        email: "alice@example.com",
        userId: "u-1",
        encryptionStatus: "ENABLED",
        isAdmin: false,
      })
    );

    expect(loggedInState).toEqual({
      isLoggedIn: true,
      displayName: "Alice",
      email: "alice@example.com",
      userId: "u-1",
      encryptionStatus: "ENABLED",
      isAdmin: false,
    });

    expect(JSON.parse(localStorage.getItem(LocalStorageConstants.USER) || "{}")).toEqual({
      displayName: "Alice",
      email: "alice@example.com",
      userId: "u-1",
      encryptionStatus: "ENABLED",
      isAdmin: false,
    });

    const loggedOutState = reducer(loggedInState, logout());
    expect(loggedOutState).toEqual({
      isLoggedIn: false,
      displayName: null,
      email: null,
      userId: null,
      encryptionStatus: null,
      isAdmin: false,
    });
    expect(localStorage.length).toBe(0);
  });
});
