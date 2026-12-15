import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import TextTemplates from "./TextTemplates";
import textTemplateApi from "@/api/modules/textTemplates.api";
import tagsApi from "@/api/modules/tags.api";
import { TextTemplate } from "@/models/TextTemplate";
import { Tag } from "@/models/Tag";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function makeTemplate(id: string, title: string, content: string): TextTemplate {
  const tpl = new TextTemplate();
  tpl.id = id;
  tpl.title = title;
  tpl.content = content;
  tpl.placeholders = [];
  tpl.createdAt = "2026-01-01T00:00:00.000Z";
  tpl.updatedAt = "2026-01-01T00:00:00.000Z";
  return tpl;
}

describe("TextTemplates page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders empty state and hides controls when logged out", () => {
    const getAllSpy = vi.spyOn(textTemplateApi, "getAll");
    renderWithProviders(<TextTemplates />);

    expect(getAllSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /add text template/i })).not.toBeInTheDocument();
    expect(screen.getByText(/waiting for some templates to appear/i)).toBeInTheDocument();
  });

  it("renders templates, filters via search, and navigates to create template page", async () => {
    const user = userEvent.setup();
    vi.spyOn(textTemplateApi, "getAll").mockResolvedValue({
      status: "success",
      data: [
        makeTemplate("t1", "Cold Outreach", "Hi there"),
        makeTemplate("t2", "Bug Triage", "Steps to reproduce"),
      ],
    });

    renderWithProviders(
      <Routes>
        <Route path="/text-templates" element={<TextTemplates />} />
        <Route path="/text-templates/create" element={<div>Create Template Route</div>} />
      </Routes>,
      { route: "/text-templates", preloadedUser: defaultLoggedInUser }
    );

    expect(await screen.findByText("Cold Outreach")).toBeInTheDocument();
    expect(screen.getByText("Bug Triage")).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText("Search..."), "Triage");
    await user.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(screen.queryByText("Cold Outreach")).not.toBeInTheDocument();
      expect(screen.getByText("Bug Triage")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /add text template/i }));
    expect(await screen.findByText("Create Template Route")).toBeInTheDocument();
  });

  it("retries a failed tag load without changing the search or filter", async () => {
    const user = userEvent.setup();
    vi.spyOn(textTemplateApi, "getAll").mockResolvedValue({ status: "success", data: [] });
    const loadTags = vi.spyOn(tagsApi, "getAll")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ status: "success", data: [] });

    renderWithProviders(<TextTemplates />, { preloadedUser: defaultLoggedInUser });
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load tags");
    await user.click(screen.getByRole("button", { name: "Retry tags" }));
    await waitFor(() => expect(loadTags).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Filter" }));
    expect(await screen.findByText("No tags yet")).toBeInTheDocument();
  });

  it("renders accessible button tag chips with aria-pressed in TextTemplatesGrid", async () => {
    const user = userEvent.setup();
    const workTag = Object.assign(new Tag(), { id: "t-work", name: "Work", color: "#3182ce" });
    const taggedTemplate = Object.assign(makeTemplate("t1", "Work Email", "Hi"), {
      tags: ["t-work"],
    });

    vi.spyOn(tagsApi, "getAll").mockResolvedValue({
      status: "success",
      data: [workTag],
    });
    vi.spyOn(textTemplateApi, "getAll").mockResolvedValue({
      status: "success",
      data: [taggedTemplate],
    });

    renderWithProviders(
      <Routes>
        <Route path="/text-templates" element={<TextTemplates />} />
      </Routes>,
      { route: "/text-templates", preloadedUser: defaultLoggedInUser }
    );

    const tagChip = await screen.findByRole("button", { name: "Work" });
    expect(tagChip).toHaveAttribute("aria-pressed", "false");

    await user.click(tagChip);
    expect(await screen.findByRole("button", { name: "Work" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });
});
