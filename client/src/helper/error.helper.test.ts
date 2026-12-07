import { describe, expect, it } from "vitest";
import { handleApiError } from "./error.helper";

describe("handleApiError", () => {
  it("extracts response message and status when available", () => {
    const result = handleApiError({
      response: {
        status: 400,
        data: { message: "Invalid input payload" },
      },
    });

    expect(result).toEqual({
      status: "error",
      data: null,
      err: {
        message: "Invalid input payload",
        status: 400,
      },
    });
  });

  it("falls back to default message and Unknown status when fields are missing", () => {
    expect(handleApiError(new Error("Network down"))).toEqual({
      status: "error",
      data: null,
      err: {
        message: "An error occurred",
        status: "Unknown",
      },
    });
  });
});
