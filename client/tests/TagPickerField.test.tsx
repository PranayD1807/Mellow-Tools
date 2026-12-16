import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TagPickerField from "../src/components/TagPickerField";
import { Tag } from "../src/models/Tag";
import { renderWithProviders } from "../src/test/testUtils";

function makeTag(id: string, name: string, color = "#3182ce"): Tag {
  const tag = new Tag();
  tag.id = id;
  tag.name = name;
  tag.color = color;
  return tag;
}

describe("TagPickerField", () => {
  it("renders selected tags, opens dropdown on focus, toggles tags, and creates a new tag", async () => {
    const user = userEvent.setup();
    const availableTags = [makeTag("t-1", "Work"), makeTag("t-2", "Study", "#38a169")];
    const onChange = vi.fn();
    const onCreateTag = vi.fn().mockResolvedValue(makeTag("t-3", "Personal", "#e53e3e"));

    renderWithProviders(
      <TagPickerField
        availableTags={availableTags}
        selectedTagIds={["t-1"]}
        onChange={onChange}
        onCreateTag={onCreateTag}
      />
    );

    // Selected tag chip is visible; dropdown is closed initially
    expect(screen.getByRole("button", { name: "Work ×" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Study" })).not.toBeInTheDocument();

    // Focus input opens dropdown
    const input = screen.getByPlaceholderText("Search or type new tag...");
    await user.click(input);
    expect(screen.getByRole("button", { name: "+ Study" })).toBeInTheDocument();

    // Clicking available tag calls onChange with added ID
    await user.click(screen.getByRole("button", { name: "+ Study" }));
    expect(onChange).toHaveBeenCalledWith(["t-1", "t-2"]);

    // Clicking selected tag removes it
    await user.click(screen.getByRole("button", { name: "Work ×" }));
    expect(onChange).toHaveBeenCalledWith([]);

    // Typing a non-matching name shows color picker and + Create button
    await user.type(input, "Personal");
    await user.click(screen.getByRole("button", { name: "Select color #e53e3e" }));
    await user.click(screen.getByRole("button", { name: '+ Create "Personal"' }));

    await waitFor(() => {
      expect(onCreateTag).toHaveBeenCalledWith("Personal", "#e53e3e");
      expect(onChange).toHaveBeenCalledWith(["t-1", "t-3"]);
    });
  });

  it("guards against duplicate creation on repeated Enter and merges against latest selection", async () => {
    const user = userEvent.setup();
    const availableTags = [makeTag("t-1", "Work")];
    const onChange = vi.fn();
    let resolveCreate!: (tag: Tag | null) => void;
    const onCreateTag = vi.fn().mockImplementation(
      () =>
        new Promise<Tag | null>((resolve) => {
          resolveCreate = resolve;
        })
    );
    const onCreatingChange = vi.fn();

    const { rerender } = renderWithProviders(
      <TagPickerField
        availableTags={availableTags}
        selectedTagIds={["t-1"]}
        onChange={onChange}
        onCreateTag={onCreateTag}
        onCreatingChange={onCreatingChange}
      />
    );

    const input = screen.getByPlaceholderText("Search or type new tag...");
    await user.click(input);
    await user.type(input, "Urgent");
    await user.keyboard("{Enter}{Enter}");

    expect(onCreateTag).toHaveBeenCalledTimes(1);
    expect(onCreatingChange).toHaveBeenCalledWith(true);

    // Simulate user removing t-1 while creation is in flight
    rerender(
      <TagPickerField
        availableTags={availableTags}
        selectedTagIds={[]}
        onChange={onChange}
        onCreateTag={onCreateTag}
        onCreatingChange={onCreatingChange}
      />
    );

    resolveCreate(makeTag("t-2", "Urgent"));

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(["t-2"]);
      expect(onCreatingChange).toHaveBeenCalledWith(false);
    });
  });

  it("renders dropdown as an overlay and allows saving in a single click after selecting a tag", async () => {
    const user = userEvent.setup();
    const availableTags = [makeTag("t-1", "Work"), makeTag("t-2", "Study")];
    const onChange = vi.fn();
    const onSave = vi.fn();

    renderWithProviders(
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <TagPickerField
          availableTags={availableTags}
          selectedTagIds={[]}
          onChange={onChange}
          dropdownPlacement="top"
        />
        <button type="submit">Save</button>
      </form>
    );

    const input = screen.getByPlaceholderText("Search tags...");
    await user.click(input);

    const tagButton = screen.getByRole("button", { name: "+ Work" });
    const dropdownContainer = tagButton.closest("div.chakra-stack");
    expect(dropdownContainer).not.toBeNull();
    expect(window.getComputedStyle(dropdownContainer!).position).toBe("absolute");

    await user.click(tagButton);
    expect(onChange).toHaveBeenCalledWith(["t-1"]);

    // Clicking Save once immediately submits without requiring a second click
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "+ Study" })).not.toBeInTheDocument();
  });
});
