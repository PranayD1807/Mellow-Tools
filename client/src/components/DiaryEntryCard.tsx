import { useEffect, useRef, useState } from "react";
import {
  Badge,
  Box,
  Flex,
  HStack,
  IconButton,
  Separator,
  Text,
  VStack,
} from "@chakra-ui/react";
import { MdDelete, MdEdit, MdOpenInFull, MdVisibility, MdVisibilityOff } from "react-icons/md";
import { DiaryEntry } from "@/models/DiaryEntry";
import { Tag } from "@/models/Tag";
import { formatDiaryDate } from "@/helper/date.helper";
import { Button } from "@/components/ui/button";
import CensoredText from "./CensoredText";
import DeleteConfirmationDialog from "./DeleteConfirmationDialog";
import DiaryEntryDialog, { DiaryEntryFormValues } from "./DiaryEntryDialog";
import DiaryEntryViewDialog from "./DiaryEntryViewDialog";

interface DiaryEntryCardProps {
  entry: DiaryEntry;
  tags?: Tag[];
  selectedTagIds?: string[];
  onTagClick?: (tagId: string) => void;
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
  onUpdate: (id: string, values: DiaryEntryFormValues) => Promise<boolean | void>;
  onDelete: (id: string) => Promise<boolean | void>;
}

const DiaryEntryCard: React.FC<DiaryEntryCardProps> = ({
  entry,
  tags = [],
  selectedTagIds = [],
  onTagClick,
  onCreateTag,
  onUpdate,
  onDelete,
}) => {
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const contentRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const checkTruncation = () => {
      setIsTruncated(el.scrollHeight > el.clientHeight + 1);
    };
    checkTruncation();
    window.addEventListener("resize", checkTruncation);
    return () => window.removeEventListener("resize", checkTruncation);
  }, [entry.content]);

  const entryTags = (entry.tags || [])
    .map((id) => tags.find((t) => t.id === id))
    .filter((t): t is Tag => !!t);

  const accentColor = entryTags[0]?.color || "gray.400";

  return (
    <Box
      minW={0}
      flexShrink={0}
      borderWidth="1px"
      borderColor={{ base: "gray.200", _dark: "whiteAlpha.200" }}
      borderLeftWidth="4px"
      borderLeftColor={accentColor}
      borderRadius="xl"
      boxShadow="sm"
      p={4}
      bg="bg.panel"
      transition="all 0.2s ease"
      _hover={{ transform: "translateY(-2px)", boxShadow: "md" }}
    >
      <VStack alignItems="stretch" gap={3} h="100%" justifyContent="space-between">
        <VStack alignItems="stretch" gap={2}>
          <HStack justifyContent="space-between" alignItems="start" gap={2}>
            <VStack alignItems="start" gap={0} minW={0}>
              <Text fontSize="xs" fontWeight="semibold" color="fg.muted">
                {formatDiaryDate(entry.entryDate)}
              </Text>
              {entry.title && (
                <Text fontSize={{ base: "md", lg: "lg" }} fontWeight="bold" lineClamp={1}>
                  {entry.title}
                </Text>
              )}
            </VStack>
            <HStack gap={1} flexShrink={0}>
              <IconButton
                aria-label="View entry"
                variant="outline"
                size="xs"
                onClick={() => setIsViewOpen(true)}
              >
                <MdOpenInFull />
              </IconButton>
              <IconButton
                aria-label={revealed ? "Hide text" : "Reveal text"}
                variant="outline"
                size="xs"
                onClick={() => setRevealed((prev) => !prev)}
              >
                {revealed ? <MdVisibilityOff /> : <MdVisibility />}
              </IconButton>
              <IconButton
                aria-label="Edit entry"
                variant="outline"
                size="xs"
                onClick={() => setIsEditOpen(true)}
              >
                <MdEdit />
              </IconButton>
              <IconButton
                aria-label="Delete entry"
                variant="outline"
                size="xs"
                colorPalette="red"
                onClick={() => setIsDeleteOpen(true)}
              >
                <MdDelete />
              </IconButton>
            </HStack>
          </HStack>

          <Separator />

          <CensoredText revealed={revealed}>
            <Text
              ref={contentRef}
              fontSize="sm"
              whiteSpace="pre-wrap"
              lineClamp={5}
              wordBreak="break-word"
            >
              {entry.content}
            </Text>
          </CensoredText>

          {isTruncated && (
            <Button
              variant="plain"
              size="xs"
              color="fg.muted"
              alignSelf="start"
              px={0}
              h="auto"
              fontWeight="medium"
              _hover={{ color: "fg", textDecoration: "underline" }}
              onClick={() => setIsViewOpen(true)}
            >
              Read full entry
            </Button>
          )}
        </VStack>

        {entryTags.length > 0 && (
          <Flex wrap="wrap" gap={1.5} pt={1}>
            {entryTags.map((tag) => {
              const isActive = selectedTagIds.includes(tag.id);
              return (
                <Badge
                  key={tag.id}
                  asChild
                  size="sm"
                  borderRadius="full"
                  px={2.5}
                  cursor={onTagClick ? "pointer" : "default"}
                  style={{
                    backgroundColor: isActive ? tag.color : `${tag.color}22`,
                    color: isActive ? "#ffffff" : tag.color,
                    border: `1px solid ${tag.color}`,
                  }}
                >
                  {onTagClick ? (
                    <button
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onTagClick(tag.id)}
                    >
                      {tag.name}
                    </button>
                  ) : (
                    <span>{tag.name}</span>
                  )}
                </Badge>
              );
            })}
          </Flex>
        )}
      </VStack>

      <DiaryEntryViewDialog
        entry={entry}
        tags={entryTags}
        open={isViewOpen}
        onOpenChange={setIsViewOpen}
        onEdit={() => setIsEditOpen(true)}
        onDelete={() => setIsDeleteOpen(true)}
      />

      <DiaryEntryDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        title="Edit Diary Entry"
        initialValues={{
          entryDate: entry.entryDate,
          title: entry.title || "",
          content: entry.content,
          tags: entry.tags || [],
        }}
        availableTags={tags}
        onCreateTag={onCreateTag}
        onSave={(values) => onUpdate(entry.id, values)}
      />

      <DeleteConfirmationDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        onDelete={async () => {
          const result = await onDelete(entry.id);
          if (result !== false) {
            setIsDeleteOpen(false);
          }
        }}
        itemName={entry.title || "this diary entry"}
      />
    </Box>
  );
};

export default DiaryEntryCard;
