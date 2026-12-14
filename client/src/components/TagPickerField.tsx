import React, { useMemo, useRef, useState } from "react";
import { Badge, Box, Flex, HStack, Input, Text, VStack } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Tag } from "@/models/Tag";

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
      const created = await onCreateTag(trimmed, "#3182ce");
      if (created) {
        onChange([...selectedTagIds, created.id]);
        setSearchQuery("");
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
            placeholder={onCreateTag ? "Add or search tags..." : "Search tags..."}
            value={searchQuery}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setDropdownOpen(false);
              } else if (e.key === "Enter" && !exactMatchExists && onCreateTag) {
                e.preventDefault();
                handleCreate();
              }
            }}
          />
          {onCreateTag && searchQuery.trim() && !exactMatchExists && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={creatingTag}
              onClick={handleCreate}
            >
              + Create
            </Button>
          )}
        </HStack>

        {/* Scrollable dropdown (shown only while searching/focused) */}
        {dropdownOpen && (
          <Box
            maxH="140px"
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
              <Text fontSize="xs" color="fg.muted" textAlign="center" py={1}>
                {availableTags.length === 0
                  ? "No tags yet. Type a name to create one."
                  : searchQuery.trim()
                    ? "No matching tags."
                    : "All tags selected."}
              </Text>
            )}
          </Box>
        )}
      </VStack>
    </Field>
  );
};

export default TagPickerField;
