import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import Diary from "./Diary";
import diaryApi from "@/api/modules/diary.api";
import tagsApi from "@/api/modules/tags.api";
import { DiaryEntry } from "@/models/DiaryEntry";
import { Tag } from "@/models/Tag";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const makeTag = (id: string, name: string, color = "#3182ce"): Tag =>
  Object.assign(new Tag(), {
    id,
    name,
    color,
    user: "u1",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  });

const makeEntry = (overrides: Partial<DiaryEntry>): DiaryEntry =>
  Object.assign(new DiaryEntry(), {
    id: "e1",
    title: "Morning Reflection",
    content: "Felt productive today.",
    tags: [],
    entryDate: "2026-12-16T00:00:00.000Z",
    user: "u1",
    createdAt: "2026-12-16T00:00:00.000Z",
    updatedAt: "2026-12-16T00:00:00.000Z",
    ...overrides,
  });

describe("Diary page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches and renders diary entries, supports tag chip filtering and creating a new entry", async () => {
    const tag1 = makeTag("t1", "Gratitude", "#38a169");
    const entry1 = makeEntry({
      id: "e1",
      title: "Morning Reflection",
      content: "Felt productive today.",
      tags: ["t1"],
    });
    const entry2 = makeEntry({
      id: "e2",
      title: "Evening Walk",
      content: "Quiet evening.",
      tags: [],
    });

    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [tag1],
      totalPages: 1,
      totalResults: 1,
      results: 1,
      page: 1,
      limit: 100,
    });

    const getAllSpy = vi.spyOn(diaryApi, "getAll").mockResolvedValue({
      status: "success",
      data: [entry1, entry2],
      totalPages: 1,
      totalResults: 2,
      results: 2,
      page: 1,
      limit: 20,
    });

    const createSpy = vi.spyOn(diaryApi, "create").mockResolvedValue({
      status: "success",
      data: makeEntry({
        id: "e3",
        title: "New Journal",
        content: "Just wrote this.",
      }),
    });

    renderWithProviders(<Diary />, {
      route: "/diary",
      preloadedUser: defaultLoggedInUser,
    });

    expect(await screen.findByText("Morning Reflection")).toBeInTheDocument();
    expect(screen.getByText("Evening Walk")).toBeInTheDocument();
    expect(screen.getByText("Gratitude")).toBeInTheDocument();

    // Click tag chip to toggle tag filter
    fireEvent.click(screen.getByText("Gratitude"));
    await waitFor(() => {
      expect(getAllSpy).toHaveBeenCalledWith(
        expect.objectContaining({ tags: ["t1"] }),
        expect.any(AbortSignal)
      );
    });

    // Clear filter
    fireEvent.click(screen.getByRole("button", { name: /clear all filters/i }));

    // Open New Entry dialog and save
    fireEvent.click(screen.getByRole("button", { name: /new entry/i }));
    const titleInput = await screen.findByPlaceholderText(/give this day a title/i);
    fireEvent.change(titleInput, {
      target: { value: "New Journal" },
    });
    fireEvent.change(screen.getByPlaceholderText(/write your thoughts/i), {
      target: { value: "Just wrote this." },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "New Journal",
          content: "Just wrote this.",
        })
      );
    });
  });

  it("switches to Calendar View, renders calendar indicators, and opens New Entry pre-filled with clicked date", async () => {
    const tag1 = makeTag("t1", "Mood", "#805ad5");
    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [tag1],
      totalPages: 1,
      totalResults: 1,
      results: 1,
      page: 1,
      limit: 100,
    });

    const getAllSpy = vi.spyOn(diaryApi, "getAll").mockResolvedValue({
      status: "success",
      data: [],
      totalPages: 1,
      totalResults: 0,
      results: 0,
      page: 1,
      limit: 20,
    });

    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const targetDate = `${y}-${m}-15`;

    const calendarSpy = vi.spyOn(diaryApi, "getCalendar").mockResolvedValue({
      status: "success",
      data: [{ date: targetDate, count: 2, tagIds: ["t1"] }],
    });

    renderWithProviders(<Diary />, {
      route: "/diary",
      preloadedUser: defaultLoggedInUser,
    });

    fireEvent.click(screen.getByRole("button", { name: /calendar/i }));

    await waitFor(() => {
      expect(calendarSpy).toHaveBeenCalled();
    });

    // Toggle Whole Month scope in side panel
    fireEvent.click(screen.getByRole("button", { name: /whole month/i }));
    await waitFor(() => {
      expect(getAllSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          dateFrom: `${y}-${m}-01`,
        }),
        expect.any(AbortSignal)
      );
    });

    const dayCell = await screen.findByTestId(`calendar-day-${targetDate}`);
    expect(dayCell).toHaveTextContent("15");
    expect(dayCell).toHaveTextContent("2");

    fireEvent.click(dayCell);

    const shortLabel = new Date(`${targetDate}T00:00:00.000Z`).toLocaleDateString(
      "en-US",
      { timeZone: "UTC", month: "short", day: "numeric" }
    );
    const quickAddBtn = await screen.findByRole("button", {
      name: new RegExp(`new entry · ${shortLabel}`, "i"),
    });
    fireEvent.click(quickAddBtn);

    await waitFor(() => {
      const dateInput = document.querySelector(
        'input[name="entryDate"]'
      ) as HTMLInputElement;
      expect(dateInput?.value).toBe(targetDate);
    });
  });

  it("toggles censor reveal/hide on diary entry cards and supports month/year select dropdowns in Calendar View", async () => {
    const entry1 = makeEntry({
      id: "e1",
      title: "Private Thought",
      content: "Secret diary text.",
    });

    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [],
      totalPages: 1,
      totalResults: 0,
      results: 0,
      page: 1,
      limit: 100,
    });

    vi.spyOn(diaryApi, "getAll").mockResolvedValue({
      status: "success",
      data: [entry1],
      totalPages: 1,
      totalResults: 1,
      results: 1,
      page: 1,
      limit: 20,
    });

    const calendarSpy = vi.spyOn(diaryApi, "getCalendar").mockResolvedValue({
      status: "success",
      data: [],
    });

    renderWithProviders(<Diary />, {
      route: "/diary",
      preloadedUser: defaultLoggedInUser,
    });

    expect(await screen.findByText("Private Thought")).toBeInTheDocument();

    // Entry content is censored by default; clicking Reveal text toggles to Hide text
    const revealBtn = screen.getByRole("button", { name: "Reveal text" });
    fireEvent.click(revealBtn);
    expect(screen.getByRole("button", { name: "Hide text" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hide text" }));
    expect(screen.getByRole("button", { name: "Reveal text" })).toBeInTheDocument();

    // Switch to Calendar View and verify month/year Chakra Select triggers
    fireEvent.click(screen.getByRole("button", { name: /calendar/i }));
    await waitFor(() => {
      expect(calendarSpy).toHaveBeenCalled();
    });

    const monthTrigger = screen.getByRole("combobox", { name: "Select month" });
    const yearTrigger = screen.getByRole("combobox", { name: "Select year" });
    expect(monthTrigger).toBeInTheDocument();
    expect(yearTrigger).toBeInTheDocument();

    fireEvent.click(monthTrigger);
    const janOption = await screen.findByRole("option", { name: "Jan" });
    fireEvent.click(janOption);

    await waitFor(() => {
      expect(calendarSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          month: 1,
        }),
        expect.any(AbortSignal)
      );
    });
  });

  it("opens full scrollable entry reader view, supports reveal toggle, and transitions to edit", async () => {
    const longContent = Array.from({ length: 12 }, (_, i) => `Paragraph ${i + 1} of my long journal entry.`).join("\n");
    const entry1 = makeEntry({
      id: "e1",
      title: "Long Reflection",
      content: longContent,
    });

    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [],
      totalPages: 1,
      totalResults: 0,
      results: 0,
      page: 1,
      limit: 100,
    });

    vi.spyOn(diaryApi, "getAll").mockResolvedValue({
      status: "success",
      data: [entry1],
      totalPages: 1,
      totalResults: 1,
      results: 1,
      page: 1,
      limit: 20,
    });

    renderWithProviders(<Diary />, {
      route: "/diary",
      preloadedUser: defaultLoggedInUser,
    });

    expect(await screen.findByText("Long Reflection")).toBeInTheDocument();

    // Open full entry reader view via "View entry" button
    fireEvent.click(screen.getByRole("button", { name: /view entry/i }));

    // Reader dialog shows word count metadata and single header reveal toggle
    expect(await screen.findByText(/84 words/i)).toBeInTheDocument();
    const revealInViewBtn = screen.getByRole("button", { name: /reveal entry text/i });
    fireEvent.click(revealInViewBtn);
    expect(screen.getByRole("button", { name: /hide entry text/i })).toBeInTheDocument();

    // Transition from reader view to Edit dialog
    fireEvent.click(screen.getByRole("button", { name: /^edit$/i }));
    expect(await screen.findByText("Edit Diary Entry")).toBeInTheDocument();
    expect(screen.getByText(/84 words ·/i)).toBeInTheDocument();
  });

  it("shows a loading indicator while diary entries are loading and hides it once loaded", async () => {
    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [],
      totalPages: 1,
      totalResults: 0,
      results: 0,
      page: 1,
      limit: 100,
    });

    let resolveEntries!: (value: {
      status: "success";
      data: DiaryEntry[];
      totalPages: number;
      totalResults: number;
      results: number;
      page: number;
      limit: number;
    }) => void;

    vi.spyOn(diaryApi, "getAll").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveEntries = resolve;
        })
    );

    renderWithProviders(<Diary />, {
      route: "/diary",
      preloadedUser: defaultLoggedInUser,
    });

    expect(await screen.findByText("Loading diary entries...")).toBeInTheDocument();

    resolveEntries({
      status: "success",
      data: [makeEntry({ id: "e1", title: "Loaded Entry" })],
      totalPages: 1,
      totalResults: 1,
      results: 1,
      page: 1,
      limit: 20,
    });

    expect(await screen.findByText("Loaded Entry")).toBeInTheDocument();
    expect(screen.queryByText("Loading diary entries...")).not.toBeInTheDocument();
  });

  it("keeps Previous button visible when advancing past an exact multiple of 20 entries", async () => {
    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [],
      totalPages: 1,
      totalResults: 0,
      results: 0,
      page: 1,
      limit: 100,
    });

    const pageOneEntries = Array.from({ length: 20 }, (_, i) =>
      makeEntry({ id: `e${i + 1}`, title: `Entry ${i + 1}` })
    );

    vi.spyOn(diaryApi, "getAll").mockImplementation(async (params) => {
      if (params?.page === 1) {
        return {
          status: "success",
          data: pageOneEntries,
          totalPages: 1,
          totalResults: 20,
          results: 20,
          page: 1,
          limit: 20,
        };
      }
      return {
        status: "success",
        data: [],
        totalPages: 1,
        totalResults: 20,
        results: 0,
        page: params?.page ?? 2,
        limit: 20,
      };
    });

    renderWithProviders(<Diary />, {
      route: "/diary",
      preloadedUser: defaultLoggedInUser,
    });

    expect(await screen.findByText("Entry 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));

    await waitFor(() => {
      expect(screen.queryByText("Entry 1")).not.toBeInTheDocument();
    });

    const prevButton = screen.getByRole("button", { name: /^previous$/i });
    expect(prevButton).toBeEnabled();
    expect(screen.queryByText(/no diary entries/i)).not.toBeInTheDocument();

    fireEvent.click(prevButton);
    expect(await screen.findByText("Entry 1")).toBeInTheDocument();
  });
});
