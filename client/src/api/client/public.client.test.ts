import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AxiosHeaders, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import publicClient from "./public.client";
import { store } from "@/store/store";
import { login } from "@/store/userSlice";

describe("publicClient", () => {
  const originalAdapter = publicClient.defaults.adapter;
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
    publicClient.defaults.adapter = originalAdapter;
    Object.defineProperty(window, "location", {
      writable: true,
      configurable: true,
      value: originalLocation,
    });
  });

  it("serializes query parameters using query-string", () => {
    const encoder = publicClient.defaults.paramsSerializer as {
      encode?: (params: Record<string, unknown>) => string;
    };
    expect(encoder.encode?.({ page: 2, tag: ["a", "b"] })).toBe("page=2&tag=a&tag=b");
  });

  it("sets JSON Content-Type for plain objects and removes it for FormData", async () => {
    const capturedConfigs: InternalAxiosRequestConfig[] = [];

    publicClient.defaults.adapter = async (config) => {
      capturedConfigs.push(config);
      const response: AxiosResponse = {
        data: { ok: true },
        status: 200,
        statusText: "OK",
        headers: new AxiosHeaders(),
        config,
      };
      return response;
    };

    await publicClient.post("/auth/signin", { email: "a@b.com" });
    expect(capturedConfigs[0].headers["Content-Type"]).toBe("application/json");

    const formData = new FormData();
    formData.append("file", "content");
    await publicClient.post("/upload", formData, {
      headers: { "Content-Type": "application/json" },
    });
    expect(capturedConfigs[1].headers["Content-Type"]).not.toBe("application/json");
  });

  it("dispatches logout and redirects to /auth on 401 responses", async () => {
    store.dispatch(
      login({
        displayName: "Tester",
        email: "tester@example.com",
        userId: "u1",
      })
    );
    expect(store.getState().user.isLoggedIn).toBe(true);

    publicClient.defaults.adapter = async (config) => {
      return Promise.reject({
        isAxiosError: true,
        config,
        response: { status: 401, data: { message: "Unauthorized" } },
      });
    };

    await expect(publicClient.get("/public-check")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(store.getState().user.isLoggedIn).toBe(false);
    expect(window.location.href).toBe("/auth");
  });

  it("rejects non-401 errors without logging out", async () => {
    store.dispatch(
      login({
        displayName: "Tester",
        email: "tester@example.com",
        userId: "u1",
      })
    );

    publicClient.defaults.adapter = async (config) => {
      return Promise.reject({
        isAxiosError: true,
        config,
        response: { status: 500, data: { message: "Server Error" } },
      });
    };

    await expect(publicClient.get("/public-check")).rejects.toMatchObject({
      response: { status: 500 },
    });

    expect(store.getState().user.isLoggedIn).toBe(true);
    expect(window.location.href).toBe("http://localhost/");
  });
});
