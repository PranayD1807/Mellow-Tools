import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import CreateTextTemplate from "./CreateTextTemplate";
import UpdateTextTemplate from "./UpdateTextTemplate";
import UseTextTemplate from "./UseTextTemplate";
import textTemplateApi from "@/api/modules/textTemplates.api";
import tagsApi from "@/api/modules/tags.api";
import { TextTemplate } from "@/models/TextTemplate";
import { Tag } from "@/models/Tag";
import { toast } from "react-toastify";
import { defaultLoggedInUser, renderWithProviders } from "@/test/testUtils";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const mockEditorState = vi.hoisted(() => ({
  content: "<p>Hello [Name]</p>",
  setContent: vi.fn((val: string) => {
    mockEditorState.content = val;
  }),
  print: vi.fn(),
}));

vi.mock("@tinymce/tinymce-react", () => ({
  Editor: ({
    onInit,
    initialValue,
  }: {
    onInit?: (_evt: unknown, editor: unknown) => void;
    initialValue?: string;
  }) => {
    React.useEffect(() => {
      if (initialValue) {
        mockEditorState.content = initialValue;
      }
      onInit?.(
        {},
        {
          getContent: () => mockEditorState.content,
          setContent: mockEditorState.setContent,
          contentWindow: { print: mockEditorState.print },
        }
      );
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <div data-testid="mock-tinymce-editor">{initialValue}</div>;
  },
}));

function makeTemplate(): TextTemplate {
  const tpl = new TextTemplate();
  tpl.id = "tpl-1";
  tpl.title = "Greeting Template";
  tpl.content = "<p>Hello [Name]</p>";
  tpl.placeholders = [{ tag: "[Name]", defaultValue: "World" }];
  tpl.createdAt = "2026-01-01T00:00:00.000Z";
  tpl.updatedAt = "2026-01-01T00:00:00.000Z";
  return tpl;
}

describe("Text template editor pages", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockEditorState.content = "<p>Start writing...</p>";
    mockEditorState.setContent.mockClear();
    mockEditorState.print.mockClear();
  });

  it("CreateTextTemplate adds placeholders and creates a template", async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(textTemplateApi, "create").mockResolvedValue({
      status: "success",
      data: makeTemplate(),
    });

    renderWithProviders(
      <Routes>
        <Route path="/text-templates/create" element={<CreateTextTemplate />} />
        <Route path="/text-templates" element={<div>Templates List</div>} />
      </Routes>,
      { route: "/text-templates/create", preloadedUser: defaultLoggedInUser }
    );

    expect(screen.getByTestId("mock-tinymce-editor")).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText("My New Template"), "Welcome Email");

    await user.click(screen.getByRole("button", { name: "Add Placeholder" }));
    await user.type(screen.getByPlaceholderText("Placeholder Tag"), "[[Name]");
    await user.type(screen.getByPlaceholderText("Enter default text (optional)"), "Alice");
    const saveButtons = screen.getAllByRole("button", { name: "Save" });
    await user.click(saveButtons[saveButtons.length - 1]);

    expect(await screen.findByText("[Name]")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Welcome Email",
          content: "<p>Start writing...</p>",
          placeholders: [{ tag: "[Name]", defaultValue: "Alice" }],
        })
      );
    });
    expect(await screen.findByText("Templates List")).toBeInTheDocument();
  });

  it("UpdateTextTemplate loads existing template and submits updates", async () => {
    const user = userEvent.setup();
    const template = makeTemplate();

    vi.spyOn(textTemplateApi, "get").mockResolvedValue({
      status: "success",
      data: template,
    });
    const updateSpy = vi.spyOn(textTemplateApi, "update").mockResolvedValue({
      status: "success",
      data: template,
    });

    renderWithProviders(
      <Routes>
        <Route path="/text-templates/update/:id" element={<UpdateTextTemplate />} />
        <Route path="/text-templates" element={<div>Updated Templates List</div>} />
      </Routes>,
      { route: "/text-templates/update/tpl-1", preloadedUser: defaultLoggedInUser }
    );

    const titleInput = await screen.findByDisplayValue("Greeting Template");
    expect(screen.getByText("[Name]")).toBeInTheDocument();

    await user.clear(titleInput);
    await user.type(titleInput, "Updated Greeting");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        "tpl-1",
        expect.objectContaining({
          title: "Updated Greeting",
        })
      );
    });
    expect(await screen.findByText("Updated Templates List")).toBeInTheDocument();
  });

  it("UseTextTemplate loads template, applies placeholder values, and exports PDF", async () => {
    const user = userEvent.setup();
    const template = makeTemplate();

    vi.spyOn(textTemplateApi, "get").mockResolvedValue({
      status: "success",
      data: template,
    });

    renderWithProviders(
      <Routes>
        <Route path="/text-templates/:id" element={<UseTextTemplate />} />
      </Routes>,
      { route: "/text-templates/tpl-1", preloadedUser: defaultLoggedInUser }
    );

    expect(await screen.findByText("Greeting Template")).toBeInTheDocument();
    const tagInput = screen.getByDisplayValue("World");

    await user.clear(tagInput);
    await user.type(tagInput, "Pranay");
    await user.click(screen.getByRole("button", { name: /apply placeholders/i }));

    expect(mockEditorState.setContent).toHaveBeenCalledWith("<p>Hello Pranay</p>");

    await user.click(screen.getByRole("button", { name: /export pdf/i }));
    expect(mockEditorState.print).toHaveBeenCalledTimes(1);
  });

  it("CreateTextTemplate shows error toast on tag creation failure, disables Save while creating, and preserves local tags over late initial GET", async () => {
    const user = userEvent.setup();
    let resolveInitialTags!: (res: { status: string; data: Tag[] }) => void;
    vi.spyOn(tagsApi, "getAll").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveInitialTags = resolve;
        }) as ReturnType<typeof tagsApi.getAll>
    );

    let resolveCreateTag!: (res: { status: string; data: Tag | null }) => void;
    vi.spyOn(tagsApi, "create")
      .mockResolvedValueOnce({
        status: "error",
        err: { message: "Tag create denied", status: "error" },
        data: null,
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCreateTag = resolve;
          }) as ReturnType<typeof tagsApi.create>
      );

    renderWithProviders(
      <Routes>
        <Route path="/text-templates/create" element={<CreateTextTemplate />} />
      </Routes>,
      { route: "/text-templates/create", preloadedUser: defaultLoggedInUser }
    );

    const tagInput = screen.getByPlaceholderText("Search or type new tag...");
    await user.click(tagInput);
    await user.type(tagInput, "BrokenTag");
    await user.click(screen.getByRole("button", { name: '+ Create "BrokenTag"' }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Tag create denied");
    });

    await user.clear(tagInput);
    await user.type(tagInput, "FreshTag");
    await user.click(screen.getByRole("button", { name: '+ Create "FreshTag"' }));

    const saveButton = screen.getByRole("button", { name: "Save" });
    expect(saveButton).toBeDisabled();

    const freshTag = Object.assign(new Tag(), { id: "t-fresh", name: "FreshTag", color: "#3182ce" });
    resolveCreateTag({ status: "success", data: freshTag });

    await waitFor(() => {
      expect(saveButton).not.toBeDisabled();
    });

    // Late initial GET returns stale/older snapshot for t-fresh plus another tag
    const staleFresh = Object.assign(new Tag(), { id: "t-fresh", name: "OlderSnapshotName", color: "#3182ce" });
    const oldTag = Object.assign(new Tag(), { id: "t-old", name: "OldTag", color: "#38a169" });
    resolveInitialTags({ status: "success", data: [staleFresh, oldTag] });

    expect(await screen.findByRole("button", { name: "FreshTag ×" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "OlderSnapshotName ×" })).not.toBeInTheDocument();
  });
});
