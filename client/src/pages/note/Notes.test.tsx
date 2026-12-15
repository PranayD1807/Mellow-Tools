import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Notes from "./Notes";
import noteApi from "@/api/modules/note.api";
import tagsApi from "@/api/modules/tags.api";
import { TextNote } from "@/models/TextNote";
import { Tag } from "@/models/Tag";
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

  it("updates and deletes an existing note", async () => {
    const user = userEvent.setup();
    const initialNote = makeNote("n-1", "Draft Note", "Initial content");
    const updatedNote = makeNote("n-1", "Final Note", "Updated content");

    vi.spyOn(noteApi, "getAll").mockResolvedValue({
      status: "success",
      data: [initialNote],
    });
    const updateSpy = vi.spyOn(noteApi, "update").mockResolvedValue({
      status: "success",
      data: updatedNote,
    });
    const deleteSpy = vi.spyOn(noteApi, "delete").mockResolvedValue({
      status: "success",
      data: null,
    });

    renderWithProviders(<Notes />, { preloadedUser: defaultLoggedInUser });

    expect(await screen.findByText("Draft Note")).toBeInTheDocument();

    // Edit note via card menu
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByText("Edit"));

    const titleInput = await screen.findByPlaceholderText("Note Title");
    await user.clear(titleInput);
    await user.type(titleInput, "Final Note");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith("n-1", {
        title: "Final Note",
        text: "Initial content",
      });
    });
    expect(await screen.findByText("Final Note")).toBeInTheDocument();

    // Delete note via card menu + confirmation dialog
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByText("Delete"));
    await user.click(await screen.findByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("n-1");
      expect(screen.queryByText("Final Note")).not.toBeInTheDocument();
    });
  });

  it("keeps a searched note's draft open when creating a tag inline", async () => {
    const user = userEvent.setup();
    vi.spyOn(tagsApi, "getAll").mockResolvedValue({ status: "success", data: [] });
    let finishCreate!: (response: Awaited<ReturnType<typeof tagsApi.create>>) => void;
    const createTag = vi.spyOn(tagsApi, "create").mockImplementation(
      () => new Promise((resolve) => { finishCreate = resolve; })
    );
    const getNotes = vi.spyOn(noteApi, "getAll").mockResolvedValue({
      status: "success",
      data: [makeNote("n1", "Sprint note", "Old draft")],
    });

    renderWithProviders(<Notes />, { preloadedUser: defaultLoggedInUser });
    await screen.findByText("Sprint note");
    await user.type(screen.getByPlaceholderText("Search..."), "Sprint");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(getNotes).toHaveBeenLastCalledWith(
      expect.objectContaining({ limit: 80 }), expect.any(AbortSignal)
    ));
    await user.click(await screen.findByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByText("Edit"));
    const text = await screen.findByPlaceholderText("Enter note text");
    await user.type(text, " with changes");
    const picker = screen.getByPlaceholderText("Search or type new tag...");
    await user.type(picker, "Draft tag{Enter}");
    expect(createTag).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await act(async () => finishCreate({
      status: "success",
      data: Object.assign(new Tag(), { id: "new-tag", name: "Draft tag" }),
    }));

    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(await screen.findByRole("button", { name: "Draft tag ×" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Enter note text")).toHaveValue("Old draft with changes");
  });

  it("allows going back when an edit removes the only result on the last page", async () => {
    const user = userEvent.setup();
    vi.spyOn(tagsApi, "getAll").mockResolvedValue({ status: "success", data: [] });
    const notes = Array.from({ length: 21 }, (_, i) => makeNote(String(i), `Match ${i}`, "Body"));
    vi.spyOn(noteApi, "getAll").mockImplementation(async ({ page, limit } = {}) => ({
      status: "success",
      data: notes.slice(((page ?? 1) - 1) * (limit ?? 20), (page ?? 1) * (limit ?? 20)),
    }));
    vi.spyOn(noteApi, "update").mockResolvedValue({
      status: "success",
      data: makeNote("20", "Edited", "Body"),
    });

    renderWithProviders(<Notes />, { preloadedUser: defaultLoggedInUser });
    await screen.findByText("Match 0");
    await user.type(screen.getByPlaceholderText("Search..."), "Match");
    await user.click(screen.getByRole("button", { name: "Search" }));
    await user.click(await screen.findByRole("button", { name: "Next" }));
    await screen.findByText("Match 20");
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByText("Edit"));
    const title = await screen.findByPlaceholderText("Note Title");
    await user.clear(title);
    await user.type(title, "Edited");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.queryByText("Match 20")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(await screen.findByText("Match 0")).toBeInTheDocument();
  });

  it("keeps NoteDialog open when save fails, uses button tag chips with aria-pressed, and applies active tag filter on create", async () => {
    const user = userEvent.setup();
    const workTag = Object.assign(new Tag(), { id: "t-work", name: "Work", color: "#3182ce" });
    const taggedNote = Object.assign(makeNote("n-1", "Work Note", "Tagged body"), {
      tags: ["t-work"],
    });
    const untaggedNote = makeNote("n-2", "Untagged Note", "Plain body");

    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [workTag],
    });
    vi.spyOn(noteApi, "getAll").mockResolvedValue({
      status: "success",
      data: [taggedNote],
    });
    const createSpy = vi
      .spyOn(noteApi, "create")
      .mockResolvedValueOnce({
        status: "error",
        err: { message: "Invalid tag", status: "error" },
        data: null,
      })
      .mockResolvedValueOnce({
        status: "success",
        data: untaggedNote,
      });

    renderWithProviders(<Notes />, { preloadedUser: defaultLoggedInUser });
    expect(await screen.findByText("Work Note")).toBeInTheDocument();

    const tagChip = await screen.findByRole("button", { name: "Work" });
    expect(tagChip).toHaveAttribute("aria-pressed", "false");
    await user.click(tagChip);
    expect(await screen.findByRole("button", { name: "Work" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    // Open Add Note dialog, submit failing save -> dialog stays open with draft
    await user.click(screen.getByRole("button", { name: /add note/i }));
    await user.type(screen.getByPlaceholderText("Note Title"), "Untagged Note");
    await user.type(screen.getByPlaceholderText("Enter note text"), "Plain body");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));
    expect(screen.getByDisplayValue("Untagged Note")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search or type new tag...")).toBeEnabled();

    // Retry succeeds -> dialog closes, untagged note is excluded under Work filter
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(2));
    await waitFor(() => {
      expect(screen.queryByPlaceholderText("Note Title")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Untagged Note")).not.toBeInTheDocument();
  });
});
