import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Notes from "./Notes";
import noteApi from "@/api/modules/note.api";
import { TextNote } from "@/models/TextNote";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function makeNote(id: string, title: string, text: string): TextNote {
  const note = new TextNote();
  note.id = id;
  note.title = title;
  note.text = text;
  note.createdAt = "2026-01-01T00:00:00.000Z";
  note.updatedAt = "2026-01-01T00:00:00.000Z";
  return note;
}

describe("Notes page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders empty state and hides controls when logged out", () => {
    const getAllSpy = vi.spyOn(noteApi, "getAll");
    renderWithProviders(<Notes />);

    expect(getAllSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /add note/i })).not.toBeInTheDocument();
    expect(screen.getByText(/waiting for some notes to appear/i)).toBeInTheDocument();
  });

  it("fetches and renders notes and supports searching and creating notes", async () => {
    const user = userEvent.setup();
    const notes = [
      makeNote("1", "Grocery List", "Milk and Bread"),
      makeNote("2", "Sprint Plan", "Finish tests"),
    ];

    vi.spyOn(noteApi, "getAll").mockResolvedValue({
      status: "success",
      data: notes,
    });
    const createdNote = makeNote("3", "New Idea", "Ship Vitest suite");
    const createSpy = vi.spyOn(noteApi, "create").mockResolvedValue({
      status: "success",
      data: createdNote,
    });

    renderWithProviders(<Notes />, { preloadedUser: defaultLoggedInUser });

    expect(await screen.findByText("Grocery List")).toBeInTheDocument();
    expect(screen.getByText("Sprint Plan")).toBeInTheDocument();

    // Filter via search button
    await user.type(screen.getByPlaceholderText("Search..."), "Sprint");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(screen.queryByText("Grocery List")).not.toBeInTheDocument();
      expect(screen.getByText("Sprint Plan")).toBeInTheDocument();
    });

    // Clear search to restore
    await user.clear(screen.getByPlaceholderText("Search..."));
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("Grocery List")).toBeInTheDocument();

    // Open Add Note dialog and submit
    await user.click(screen.getByRole("button", { name: /add note/i }));
    await user.type(screen.getByPlaceholderText("Note Title"), "New Idea");
    await user.type(screen.getByPlaceholderText("Enter note text"), "Ship Vitest suite");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        title: "New Idea",
        text: "Ship Vitest suite",
      });
    });
    expect(await screen.findByText("New Idea")).toBeInTheDocument();
  });
});
