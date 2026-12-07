import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Bookmarks from "./Bookmarks";
import bookmarkApi from "@/api/modules/bookmarks.api";
import { Bookmark } from "@/models/Bookmark";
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
});
