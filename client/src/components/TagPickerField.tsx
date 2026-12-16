import React, { useMemo, useRef, useState } from "react";
import { Badge, Flex, Input, Text, VStack } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Tag } from "@/models/Tag";
import TagColorPicker from "@/components/TagColorPicker";

interface TagPickerFieldProps {
  availableTags: Tag[];
  selectedTagIds: string[];
  onChange: (tagIds: string[]) => void;
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
  disabled?: boolean;
  onCreatingChange?: (creating: boolean) => void;
  dropdownPlacement?: "top" | "bottom";
}

const TagPickerField: React.FC<TagPickerFieldProps> = ({
  availableTags,
  selectedTagIds,
  onChange,
  onCreateTag,
  disabled = false,
  onCreatingChange,
  dropdownPlacement = "bottom",
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [newColor, setNewColor] = useState("#3182ce");
  const [creatingTag, setCreatingTag] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const creatingRef = useRef(false);
  const selectedTagIdsRef = useRef(selectedTagIds);
  selectedTagIdsRef.current = selectedTagIds;

  const selectedTags = useMemo(
    () =>
      selectedTagIds
        .map((id) => availableTags.find((t) => t.id === id))
        .filter((t): t is Tag => !!t),
    [availableTags, selectedTagIds]
  );

  const filteredTags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const unselected = availableTags.filter((t) => !selectedTagIds.includes(t.id));
    if (!q) return unselected;
    return unselected.filter((t) => t.name.toLowerCase().includes(q));
  }, [availableTags, selectedTagIds, searchQuery]);

  const exactMatchExists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? availableTags.some((t) => t.name.toLowerCase() === q) : true;
  }, [availableTags, searchQuery]);

  const canCreateNew = Boolean(onCreateTag && searchQuery.trim() && !exactMatchExists);

  const handleToggle = (tagId: string) => {
    if (disabled) return;
    const isSelected = selectedTagIds.includes(tagId);
    onChange(
      isSelected
        ? selectedTagIds.filter((id) => id !== tagId)
        : [...selectedTagIds, tagId]
    );
  };

  const handleCreate = async () => {
    const trimmed = searchQuery.trim();
    if (disabled || creatingRef.current || !canCreateNew || !onCreateTag) return;
    creatingRef.current = true;
    setCreatingTag(true);
    onCreatingChange?.(true);
    try {
      const created = await onCreateTag(trimmed, newColor);
      if (created) {
        const latest = selectedTagIdsRef.current;
        onChange(latest.includes(created.id) ? latest : [...latest, created.id]);
        setSearchQuery("");
        setNewColor("#3182ce");
      }
    } finally {
      creatingRef.current = false;
      setCreatingTag(false);
      onCreatingChange?.(false);
    }
  };

  return (
    <Field label="Tags (Optional)">
      <VStack
        ref={containerRef}
        align="stretch"
        gap={2}
        w="100%"
        position="relative"
        onBlur={(e) => {
          if (!containerRef.current?.contains(e.relatedTarget as Node)) {
            setDropdownOpen(false);
          }
        }}
      >
        {/* Selected tags */}
        {selectedTags.length > 0 && (
          <Flex wrap="wrap" gap={1.5}>
            {selectedTags.map((tag) => (
              <Badge
                key={tag.id}
                asChild
                px={2.5}
                py={1}
                borderRadius="full"
                cursor="pointer"
                variant="solid"
                style={{ backgroundColor: tag.color || "#3182ce", color: "#fff" }}
                onClick={() => handleToggle(tag.id)}
              >
                <button type="button" disabled={disabled}>{tag.name} ×</button>
              </Badge>
            ))}
          </Flex>
        )}

        {/* Search / Create input */}
        <Input
          size="sm"
          placeholder={onCreateTag ? "Search or type new tag..." : "Search tags..."}
          value={searchQuery}
          disabled={disabled}
          onFocus={() => setDropdownOpen(true)}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setDropdownOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setDropdownOpen(false);
            } else if (e.key === "Enter" && canCreateNew) {
              e.preventDefault();
              handleCreate();
            }
          }}
        />

        {/* Scrollable dropdown (shown while searching/focused) */}
        {dropdownOpen && !disabled && (
          <VStack
            align="stretch"
            gap={2}
            maxH="180px"
            overflowY="auto"
            borderWidth="1px"
            borderRadius="md"
            p={2}
            bg="bg.panel"
            shadow="md"
            position="absolute"
            left={0}
            right={0}
            zIndex={20}
            {...(dropdownPlacement === "top"
              ? { bottom: "100%", mb: 1 }
              : { top: "100%", mt: 1 })}
          >
            {filteredTags.length > 0 ? (
              <Flex wrap="wrap" gap={1.5}>
                {filteredTags.map((tag) => (
                  <Badge
                    key={tag.id}
                    asChild
                    px={2.5}
                    py={1}
                    borderRadius="full"
                    cursor="pointer"
                    variant="outline"
                    style={{
                      borderColor: tag.color || "#3182ce",
                      color: tag.color || "#3182ce",
                    }}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleToggle(tag.id)}
                  >
                    <button type="button" disabled={disabled}>+ {tag.name}</button>
                  </Badge>
                ))}
              </Flex>
            ) : (
              !canCreateNew && (
                <Text fontSize="xs" color="fg.muted" textAlign="center" py={1}>
                  {availableTags.length === 0
                    ? "Type a tag name above to create one."
                    : searchQuery.trim()
                      ? "No matching tags."
                      : "All tags selected."}
                </Text>
              )
            )}

            {canCreateNew && (
              <Flex
                align="center"
                justify="space-between"
                gap={2}
                pt={filteredTags.length > 0 ? 2 : 0}
                borderTopWidth={filteredTags.length > 0 ? "1px" : "0"}
                wrap="wrap"
              >
                <TagColorPicker value={newColor} onChange={setNewColor} size="sm" />
                <Button
                  type="button"
                  size="xs"
                  colorPalette="blue"
                  loading={creatingTag}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleCreate}
                >
                  + Create "{searchQuery.trim()}"
                </Button>
              </Flex>
            )}
          </VStack>
        )}
      </VStack>
    </Field>
  );
};

export default TagPickerField;
