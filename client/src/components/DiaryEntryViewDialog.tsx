import { useEffect, useState } from "react";
import {
  Badge,
  Flex,
  HStack,
  IconButton,
  Text,
  VStack,
} from "@chakra-ui/react";
import { MdDelete, MdEdit, MdVisibility, MdVisibilityOff } from "react-icons/md";
import { Button } from "@/components/ui/button";
import { CloseButton } from "@/components/ui/close-button";
import {
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogRoot,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDiaryDate } from "@/helper/date.helper";
import { DiaryEntry } from "@/models/DiaryEntry";
import { Tag } from "@/models/Tag";
import CensoredText from "./CensoredText";

interface DiaryEntryViewDialogProps {
  entry: DiaryEntry;
  tags?: Tag[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}

const DiaryEntryViewDialog: React.FC<DiaryEntryViewDialogProps> = ({
  entry,
  tags = [],
  open,
  onOpenChange,
  onEdit,
  onDelete,
}) => {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!open) {
      setRevealed(false);
    }
  }, [open]);
  const accentColor = tags[0]?.color || "gray.400";
  const wordCount = entry.content.trim()
    ? entry.content.trim().split(/\s+/).length
    : 0;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 200));

  return (
    <DialogRoot
      motionPreset="slide-in-bottom"
      placement="center"
      size={{ base: "lg", md: "xl" }}
      scrollBehavior="inside"
      lazyMount
      open={open}
      onOpenChange={(e) => onOpenChange(e.open)}
    >
      <DialogContent
        maxH={{ base: "85dvh", md: "80vh" }}
        mx={{ base: 3, md: 0 }}
        borderRadius="2xl"
        borderTopWidth="4px"
        borderTopColor={accentColor}
      >
        <DialogHeader borderBottomWidth="1px" pb={4}>
          <Flex justifyContent="space-between" alignItems="start" gap={3} w="100%">
            <VStack alignItems="start" gap={1} minW={0}>
              <HStack gap={2} wrap="wrap">
                <Text fontSize="xs" fontWeight="semibold" color="fg.muted">
                  {formatDiaryDate(entry.entryDate)}
                </Text>
                <Text fontSize="xs" color="fg.muted">
                  ·
                </Text>
                <Text fontSize="xs" color="fg.muted">
                  {wordCount} {wordCount === 1 ? "word" : "words"} ({readMinutes} min read)
                </Text>
              </HStack>
              <DialogTitle fontSize={{ base: "lg", md: "xl" }} fontWeight="bold" lineHeight="1.3">
                {entry.title || "Diary Entry"}
              </DialogTitle>
            </VStack>

            <HStack gap={1.5} alignItems="center" flexShrink={0}>
              <IconButton
                aria-label={revealed ? "Hide entry text" : "Reveal entry text"}
                variant="subtle"
                size="sm"
                borderRadius="lg"
                onClick={() => setRevealed((prev) => !prev)}
              >
                {revealed ? <MdVisibilityOff /> : <MdVisibility />}
              </IconButton>
              <CloseButton
                size="sm"
                variant="subtle"
                borderRadius="lg"
                onClick={() => onOpenChange(false)}
              />
            </HStack>
          </Flex>
        </DialogHeader>

        <DialogBody py={6}>
          <VStack alignItems="stretch" gap={5}>
            {tags.length > 0 && (
              <Flex wrap="wrap" gap={2} pb={3} borderBottomWidth="1px">
                {tags.map((tag) => (
                  <Badge
                    key={tag.id}
                    size="sm"
                    borderRadius="full"
                    px={3}
                    py={0.5}
                    style={{
                      backgroundColor: `${tag.color}22`,
                      color: tag.color,
                      border: `1px solid ${tag.color}`,
                    }}
                  >
                    {tag.name}
                  </Badge>
                ))}
              </Flex>
            )}

            <CensoredText revealed={revealed}>
              <Text
                fontSize="md"
                lineHeight="1.8"
                whiteSpace="pre-wrap"
                wordBreak="break-word"
              >
                {entry.content}
              </Text>
            </CensoredText>
          </VStack>
        </DialogBody>

        <DialogFooter borderTopWidth="1px" pt={3} justifyContent="space-between" w="100%">
          <Button
            size="sm"
            variant="outline"
            colorPalette="red"
            onClick={() => {
              onOpenChange(false);
              onDelete();
            }}
          >
            <MdDelete />
            Delete
          </Button>
          <HStack gap={2}>
            <Button size="sm" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onEdit();
              }}
            >
              <MdEdit />
              Edit
            </Button>
          </HStack>
        </DialogFooter>
      </DialogContent>
    </DialogRoot>
  );
};

export default DiaryEntryViewDialog;
