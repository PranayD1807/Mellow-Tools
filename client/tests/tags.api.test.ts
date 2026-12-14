import { beforeEach, describe, expect, it, vi } from "vitest";
import tagsApi from "../src/api/modules/tags.api";
import privateClient from "../src/api/client/private.client";
import { Tag, CreateTagData } from "../src/models/Tag";

describe("tagsApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(Tag.prototype, "decrypt").mockImplementation(async function (this: Tag) {
      return this;
    });
    vi.spyOn(CreateTagData.prototype, "encrypt").mockImplementation(async function (this: CreateTagData) {
      return this;
    });
  });

  it("getAll fetches tags and sorts them alphabetically", async () => {
    vi.spyOn(privateClient, "get").mockResolvedValue({
      data: {
        status: "success",
        data: [
          { id: "1", name: "Zebra", color: "#3182ce" },
          { id: "2", name: "alpha", color: "#38a169" },
        ],
        results: 2,
        page: 1,
        limit: 100,
        totalPages: 1,
        totalResults: 2,
      },
    });

    const res = await tagsApi.getAll({ limit: 100 });
    expect(res.data?.map((t) => t.name)).toEqual(["alpha", "Zebra"]);
  });

  it("create, update, and delete call expected endpoints", async () => {
    const postSpy = vi.spyOn(privateClient, "post").mockResolvedValue({
      data: { status: "success", data: { id: "t-1", name: "Work", color: "#3182ce" } },
    });
    const patchSpy = vi.spyOn(privateClient, "patch").mockResolvedValue({
      data: { status: "success", data: { id: "t-1", name: "Office", color: "#38a169" } },
    });
    const deleteSpy = vi.spyOn(privateClient, "delete").mockResolvedValue({
      data: { status: "success", data: null },
    });

    const created = await tagsApi.create({ name: "Work", color: "#3182ce" });
    expect(postSpy).toHaveBeenCalled();
    expect(created.data?.name).toBe("Work");

    const updated = await tagsApi.update("t-1", { name: "Office", color: "#38a169" });
    expect(patchSpy).toHaveBeenCalledWith("tags/t-1", expect.any(Object));
    expect(updated.data?.name).toBe("Office");

    await tagsApi.delete("t-1");
    expect(deleteSpy).toHaveBeenCalledWith("tags/t-1");
  });
});
