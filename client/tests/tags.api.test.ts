import { beforeEach, describe, expect, it, vi } from "vitest";
import tagsApi from "../src/api/modules/tags.api";
import { fetchAllTags, mergeTags } from "../src/helper/tag.helper";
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

  it("listAll fetches remaining pages when totalPages > 1", async () => {
    const getSpy = vi
      .spyOn(privateClient, "get")
      .mockResolvedValueOnce({
        data: {
          status: "success",
          data: [{ id: "1", name: "Zebra", color: "#3182ce" }],
          results: 1,
          page: 1,
          limit: 100,
          totalPages: 2,
          totalResults: 2,
        },
      })
      .mockResolvedValueOnce({
        data: {
          status: "success",
          data: [{ id: "2", name: "Alpha", color: "#38a169" }],
          results: 1,
          page: 2,
          limit: 100,
          totalPages: 2,
          totalResults: 2,
        },
      });

    const res = await fetchAllTags();
    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(res.data?.map((t) => t.name)).toEqual(["Alpha", "Zebra"]);
  });

  it("mergeTags gives primary precedence over fallback and deduplicates", () => {
    const primary = Object.assign(new Tag(), { id: "1", name: "Updated", color: "#000" });
    const fallback = Object.assign(new Tag(), { id: "1", name: "Stale", color: "#fff" });
    const extra = Object.assign(new Tag(), { id: "2", name: "Alpha", color: "#111" });

    const merged = mergeTags([primary], [fallback, extra]);
    expect(merged.map((t) => `${t.id}:${t.name}`)).toEqual(["2:Alpha", "1:Updated"]);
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
