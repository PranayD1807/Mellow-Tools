import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import CreateTextTemplate from "./CreateTextTemplate";
import UpdateTextTemplate from "./UpdateTextTemplate";
import UseTextTemplate from "./UseTextTemplate";
import textTemplateApi from "@/api/modules/textTemplates.api";
import { TextTemplate } from "@/models/TextTemplate";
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
});
