import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Bookmarks from "./Bookmarks";
import bookmarkApi from "@/api/modules/bookmarks.api";
import tagsApi from "@/api/modules/tags.api";
import { Bookmark } from "@/models/Bookmark";
import { Tag } from "@/models/Tag";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function makeBookmark(id: string, label: string, url: string, note = ""): Bookmark {
  const bookmark = new Bookmark();
  bookmark.id = id;
  bookmark.label = label;
  bookmark.url = url;
  bookmark.note = note;
  bookmark.logoUrl = "";
  bookmark.createdAt = "2026-01-01T00:00:00.000Z";
  bookmark.updatedAt = "2026-01-01T00:00:00.000Z";
  return bookmark;
}

describe("Bookmarks page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders empty state and hides controls when logged out", () => {
    const getAllSpy = vi.spyOn(bookmarkApi, "getAll");
    renderWithProviders(<Bookmarks />);

    expect(getAllSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /add bookmark/i })).not.toBeInTheDocument();
    expect(screen.getByText(/waiting for some bookmarks to appear/i)).toBeInTheDocument();
  });

  it("fetches and renders bookmarks and filters on search", async () => {
    const user = userEvent.setup();
    vi.spyOn(bookmarkApi, "getAll").mockResolvedValue({
      status: "success",
      data: [
        makeBookmark("1", "React Docs", "https://react.dev", "UI library"),
        makeBookmark("2", "Vitest", "https://vitest.dev", "Testing framework"),
      ],
    });

    renderWithProviders(<Bookmarks />, { preloadedUser: defaultLoggedInUser });

    expect(await screen.findByText("React Docs")).toBeInTheDocument();
    expect(screen.getByText("Vitest")).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText("Search..."), "Vitest");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(screen.queryByText("React Docs")).not.toBeInTheDocument();
      expect(screen.getByText("Vitest")).toBeInTheDocument();
    });
  });

  it("creates, updates, and deletes a bookmark", async () => {
    const user = userEvent.setup();
    const initialBookmark = makeBookmark("b-1", "MDN", "https://developer.mozilla.org", "Docs");
    const createdBookmark = makeBookmark("b-2", "GitHub", "https://github.com", "Code");
    const updatedBookmark = makeBookmark("b-2", "GitHub Docs", "https://docs.github.com", "Code");

    vi.spyOn(bookmarkApi, "getAll").mockResolvedValue({
      status: "success",
      data: [initialBookmark],
    });
    const createSpy = vi.spyOn(bookmarkApi, "create").mockResolvedValue({
      status: "success",
      data: createdBookmark,
    });
    const updateSpy = vi.spyOn(bookmarkApi, "update").mockResolvedValue({
      status: "success",
      data: updatedBookmark,
    });
    const deleteSpy = vi.spyOn(bookmarkApi, "delete").mockResolvedValue({
      status: "success",
      data: null,
    });

    renderWithProviders(<Bookmarks />, { preloadedUser: defaultLoggedInUser });

    expect(await screen.findByText("MDN")).toBeInTheDocument();

    // Create bookmark
    await user.click(screen.getByRole("button", { name: /add bookmark/i }));
    await user.type(screen.getByPlaceholderText("Bookmark Label"), "GitHub");
    await user.type(screen.getByPlaceholderText("https://example.com"), "https://github.com");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          label: "GitHub",
          url: "https://github.com",
          logoUrl: expect.stringContaining("img.logo.dev/github.com"),
        })
      );
    });
    expect(await screen.findByText("GitHub")).toBeInTheDocument();

    // Update second bookmark
    const menuButtons = screen.getAllByRole("button", { name: "Open menu" });
    await user.click(menuButtons[0]);
    await user.click(await screen.findByText("Edit"));

    const labelInput = await screen.findByPlaceholderText("Bookmark Label");
    await user.clear(labelInput);
    await user.type(labelInput, "GitHub Docs");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        "b-2",
        expect.objectContaining({ label: "GitHub Docs" })
      );
    });
    expect(await screen.findByText("GitHub Docs")).toBeInTheDocument();

    // Delete second bookmark
    await user.click(screen.getAllByRole("button", { name: "Open menu" })[0]);
    await user.click(await screen.findByText("Delete"));
    await user.click(await screen.findByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("b-2");
      expect(screen.queryByText("GitHub Docs")).not.toBeInTheDocument();
    });
  });

  it("keeps newer search results when an older edit finishes", async () => {
    const user = userEvent.setup();
    const react = makeBookmark("b1", "React Docs", "https://react.dev");
    const vitest = makeBookmark("b2", "Vitest", "https://vitest.dev");
    vi.spyOn(tagsApi, "getAll").mockResolvedValue({ status: "success", data: [] });
    vi.spyOn(bookmarkApi, "getAll").mockResolvedValue({ status: "success", data: [react, vitest] });
    let finishUpdate!: (response: Awaited<ReturnType<typeof bookmarkApi.update>>) => void;
    const update = vi.spyOn(bookmarkApi, "update").mockImplementation(
      () => new Promise((resolve) => { finishUpdate = resolve; })
    );

    renderWithProviders(<Bookmarks />, { preloadedUser: defaultLoggedInUser });
    await screen.findByText("React Docs");
    const search = screen.getByPlaceholderText("Search...");
    await user.type(search, "React");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(screen.queryByText("Vitest")).not.toBeInTheDocument());
    await user.click(await screen.findByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByText("Edit"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(screen.getByPlaceholderText("Search or type new tag...")).toBeDisabled();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.clear(search);
    await user.type(search, "Vitest");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText("Vitest")).toBeInTheDocument();
    await act(async () => finishUpdate({ status: "success", data: react }));
    expect(screen.getByText("Vitest")).toBeInTheDocument();
    expect(screen.queryByText("React Docs")).not.toBeInTheDocument();
  });

  it("keeps BookmarkDialog open when save fails and excludes created items that do not match active tag filter", async () => {
    const user = userEvent.setup();
    const workTag = Object.assign(new Tag(), { id: "t-work", name: "Work", color: "#3182ce" });
    const taggedBookmark = Object.assign(makeBookmark("b-1", "Work Docs", "https://work.dev"), {
      tags: ["t-work"],
    });
    const untaggedBookmark = makeBookmark("b-2", "Untagged", "https://untagged.dev");

    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [workTag],
    });
    vi.spyOn(bookmarkApi, "getAll").mockResolvedValue({
      status: "success",
      data: [taggedBookmark],
    });
    const createSpy = vi
      .spyOn(bookmarkApi, "create")
      .mockResolvedValueOnce({
        status: "error",
        err: { message: "Invalid tag", status: "error" },
        data: null,
      })
      .mockResolvedValueOnce({
        status: "success",
        data: untaggedBookmark,
      });

    renderWithProviders(<Bookmarks />, { preloadedUser: defaultLoggedInUser });
    expect(await screen.findByText("Work Docs")).toBeInTheDocument();

    // Activate Work tag filter via accessible button chip
    await user.click(await screen.findByRole("button", { name: "Work" }));

    // Open Add Bookmark dialog, submit failing save -> dialog stays open with draft
    await user.click(screen.getByRole("button", { name: /add bookmark/i }));
    await user.type(screen.getByPlaceholderText("Bookmark Label"), "Untagged");
    await user.type(screen.getByPlaceholderText("https://example.com"), "https://untagged.dev");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(screen.getByDisplayValue("Untagged")).toBeInTheDocument();

    // Retry succeeds -> dialog closes, untagged item is NOT shown under Work filter
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2));
    await waitFor(() => {
      expect(screen.queryByPlaceholderText("Bookmark Label")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Untagged")).not.toBeInTheDocument();
  });

  it("keeps the more options button visible on mobile (base) viewports", async () => {
    vi.spyOn(tagsApi, "getAll").mockResolvedValue({ status: "success", data: [] });
    vi.spyOn(bookmarkApi, "getAll").mockResolvedValue({
      status: "success",
      data: [makeBookmark("b-1", "MDN", "https://developer.mozilla.org")],
    });

    renderWithProviders(<Bookmarks />, { preloadedUser: defaultLoggedInUser });

    const menuButton = await screen.findByRole("button", { name: "Open menu" });
    expect(menuButton).toBeVisible();
    expect(window.getComputedStyle(menuButton).opacity).not.toBe("0");
  });
});
