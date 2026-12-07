import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios, { AxiosHeaders, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import privateClient from "./private.client";
import LocalStorageConstants from "@/constants/localStorage.constants";
import { store } from "@/store/store";
import { login } from "@/store/userSlice";

describe("privateClient", () => {
  const originalAdapter = privateClient.defaults.adapter;
  const originalLocation = window.location;

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(console, "log").mockImplementation(() => {});
    Object.defineProperty(window, "location", {
      writable: true,
      configurable: true,
      value: { ...originalLocation, href: "http://localhost/" },
    });
  });

  afterEach(() => {
    privateClient.defaults.adapter = originalAdapter;
    Object.defineProperty(window, "location", {
      writable: true,
      configurable: true,
      value: originalLocation,
    });
  });

  it("serializes query params and attaches Authorization header and Content-Type", async () => {
    localStorage.setItem(LocalStorageConstants.JWT_TOKEN, "jwt-abc");
    const capturedConfigs: InternalAxiosRequestConfig[] = [];

    privateClient.defaults.adapter = async (config) => {
      capturedConfigs.push(config);
      const response: AxiosResponse = {
        data: { status: "success" },
        status: 200,
        statusText: "OK",
        headers: new AxiosHeaders(),
        config,
      };
      return response;
    };

    const encoder = privateClient.defaults.paramsSerializer as {
      encode?: (params: Record<string, unknown>) => string;
    };
    expect(encoder.encode?.({ status: "Applied", page: 1 })).toBe("page=1&status=Applied");

    await privateClient.post("/notes", { title: "Hello" });
    expect(capturedConfigs[0].headers["Authorization"]).toBe("Bearer jwt-abc");
    expect(capturedConfigs[0].headers["Content-Type"]).toBe("application/json");

    const formData = new FormData();
    formData.append("image", "blob");
    await privateClient.post("/notes/upload", formData, {
      headers: { "Content-Type": "application/json" },
    });
    expect(capturedConfigs[1].headers["Authorization"]).toBe("Bearer jwt-abc");
    expect(capturedConfigs[1].headers["Content-Type"]).not.toBe("application/json");
  });

  it("refreshes expired JWT on 401 and retries original request", async () => {
    localStorage.setItem(LocalStorageConstants.JWT_TOKEN, "expired-jwt");
    localStorage.setItem(LocalStorageConstants.REFRESH_TOKEN, "valid-refresh");
    store.dispatch(
      login({
        displayName: "Tester",
        email: "tester@example.com",
        userId: "u1",
      })
    );

    const postSpy = vi.spyOn(axios, "post").mockResolvedValue({
      data: {
        status: "success",
        token: "new-jwt",
        refreshToken: "new-refresh",
      },
    });

    let callCount = 0;
    privateClient.defaults.adapter = async (config) => {
      callCount += 1;
      if (callCount === 1) {
        return Promise.reject({
          isAxiosError: true,
          config,
          response: { status: 401, data: { message: "Token expired" } },
        });
      }
      return {
        data: { status: "success", items: [1, 2] },
        status: 200,
        statusText: "OK",
        headers: new AxiosHeaders(),
        config,
      };
    };

    const res = await privateClient.get("/notes");

    expect(res.data).toEqual({ status: "success", items: [1, 2] });
    expect(callCount).toBe(2);
    expect(postSpy).toHaveBeenCalledWith(
      expect.stringContaining("auth/refresh-token"),
      { refreshToken: "valid-refresh" }
    );
    expect(localStorage.getItem(LocalStorageConstants.JWT_TOKEN)).toBe("new-jwt");
    expect(localStorage.getItem(LocalStorageConstants.REFRESH_TOKEN)).toBe("new-refresh");
    expect(store.getState().user.isLoggedIn).toBe(true);
  });

  it("logs out and redirects to /auth when refresh token fails", async () => {
    localStorage.setItem(LocalStorageConstants.JWT_TOKEN, "expired-jwt");
    localStorage.setItem(LocalStorageConstants.REFRESH_TOKEN, "bad-refresh");
    store.dispatch(
      login({
        displayName: "Tester",
        email: "tester@example.com",
        userId: "u1",
      })
    );

    vi.spyOn(axios, "post").mockRejectedValue(new Error("Refresh failed"));

    privateClient.defaults.adapter = async (config) => {
      return Promise.reject({
        isAxiosError: true,
        config,
        response: { status: 401, data: { message: "Unauthorized" } },
      });
    };

    await expect(privateClient.get("/notes")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(localStorage.getItem(LocalStorageConstants.JWT_TOKEN)).toBeNull();
    expect(localStorage.getItem(LocalStorageConstants.REFRESH_TOKEN)).toBeNull();
    expect(store.getState().user.isLoggedIn).toBe(false);
    expect(window.location.href).toBe("/auth");
  });

  it("prevents infinite retry loop when __isRetryRequest is already true", async () => {
    localStorage.setItem(LocalStorageConstants.JWT_TOKEN, "jwt-1");
    localStorage.setItem(LocalStorageConstants.REFRESH_TOKEN, "refresh-1");
    const postSpy = vi.spyOn(axios, "post");

    privateClient.defaults.adapter = async (config) => {
      return Promise.reject({
        isAxiosError: true,
        config: { ...config, __isRetryRequest: true },
        response: { status: 401, data: { message: "Still unauthorized" } },
      });
    };

    await expect(privateClient.get("/notes")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(postSpy).not.toHaveBeenCalled();
    expect(window.location.href).toBe("/auth");
    expect(localStorage.getItem(LocalStorageConstants.JWT_TOKEN)).toBeNull();
  });

  it("sets __isRetryRequest and logs out without looping when retried request also returns 401", async () => {
    localStorage.setItem(LocalStorageConstants.JWT_TOKEN, "expired-jwt");
    localStorage.setItem(LocalStorageConstants.REFRESH_TOKEN, "valid-refresh");
    store.dispatch(
      login({
        displayName: "Tester",
        email: "tester@example.com",
        userId: "u1",
      })
    );

    const postSpy = vi.spyOn(axios, "post").mockResolvedValue({
      data: {
        status: "success",
        token: "fresh-jwt",
        refreshToken: "fresh-refresh",
      },
    });

    let adapterCalls = 0;
    privateClient.defaults.adapter = async (config) => {
      adapterCalls += 1;
      return Promise.reject({
        isAxiosError: true,
        config,
        response: { status: 401, data: { message: "Unauthorized" } },
      });
    };

    await expect(privateClient.get("/notes")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(adapterCalls).toBe(2);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(LocalStorageConstants.JWT_TOKEN)).toBeNull();
    expect(localStorage.getItem(LocalStorageConstants.REFRESH_TOKEN)).toBeNull();
    expect(store.getState().user.isLoggedIn).toBe(false);
    expect(window.location.href).toBe("/auth");
  });

  it("clears tokens and redirects to /auth on 401 when refresh token is missing", async () => {
    localStorage.setItem(LocalStorageConstants.JWT_TOKEN, "jwt-only");
    const postSpy = vi.spyOn(axios, "post");

    privateClient.defaults.adapter = async (config) => {
      return Promise.reject({
        isAxiosError: true,
        config,
        response: { status: 401, data: { message: "Unauthorized" } },
      });
    };

    await expect(privateClient.get("/notes")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(postSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem(LocalStorageConstants.JWT_TOKEN)).toBeNull();
    expect(window.location.href).toBe("/auth");
  });
});
