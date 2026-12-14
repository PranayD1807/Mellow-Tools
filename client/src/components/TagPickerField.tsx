import React, { useMemo, useRef, useState } from "react";
import { Badge, chakra, Flex, HStack, Input, Text, VStack } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Tag } from "@/models/Tag";

const TAG_COLORS = [
  "#3182ce",
  "#38a169",
  "#805ad5",
  "#d69e2e",
  "#e53e3e",
  "#dd6b20",
  "#319795",
  "#d53f8c",
];

interface TagPickerFieldProps {
  availableTags: Tag[];
  selectedTagIds: string[];
  onChange: (tagIds: string[]) => void;
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
}

const TagPickerField: React.FC<TagPickerFieldProps> = ({
  availableTags,
  selectedTagIds,
  onChange,
  onCreateTag,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [newColor, setNewColor] = useState(TAG_COLORS[0]);
  const [creatingTag, setCreatingTag] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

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
    const isSelected = selectedTagIds.includes(tagId);
    onChange(
      isSelected
        ? selectedTagIds.filter((id) => id !== tagId)
        : [...selectedTagIds, tagId]
    );
  };

  const handleCreate = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed || !onCreateTag) return;
    setCreatingTag(true);
    try {
      const created = await onCreateTag(trimmed, newColor);
      if (created) {
        onChange([...selectedTagIds, created.id]);
        setSearchQuery("");
        setNewColor(TAG_COLORS[0]);
      }
    } finally {
      setCreatingTag(false);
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
                <button type="button">{tag.name} ×</button>
              </Badge>
            ))}
          </Flex>
        )}

        {/* Search / Create input */}
        <HStack gap={2}>
          <Input
            size="sm"
            placeholder={onCreateTag ? "Search or type new tag..." : "Search tags..."}
            value={searchQuery}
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
          {canCreateNew && (
            <Button
              type="button"
              size="sm"
              colorPalette="blue"
              loading={creatingTag}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleCreate}
            >
              + Create
            </Button>
          )}
        </HStack>

        {/* Scrollable dropdown (shown while searching/focused) */}
        {dropdownOpen && (
          <VStack
            align="stretch"
            gap={2}
            maxH="180px"
            overflowY="auto"
            borderWidth="1px"
            borderRadius="md"
            p={2}
            bg="bg.panel"
            shadow="sm"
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
                    <button type="button">+ {tag.name}</button>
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
                <HStack gap={1.5}>
                  {TAG_COLORS.map((color) => (
                    <chakra.button
                      key={color}
                      type="button"
                      w="16px"
                      h="16px"
                      borderRadius="full"
                      bg={color}
                      border={newColor === color ? "2px solid" : "none"}
                      borderColor="fg"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setNewColor(color)}
                      aria-label={`Select tag color ${color}`}
                    />
                  ))}
                </HStack>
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
