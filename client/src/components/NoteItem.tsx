import { useState } from "react";
import {
  Badge,
  Flex,
  Text,
  HStack,
  VStack,
  IconButton,
  Separator,
  Link,
  GridItem,
} from "@chakra-ui/react";
import {
  MdEdit,
  MdDelete,
  MdVisibility,
  MdVisibilityOff,
  MdContentCopy,
} from "react-icons/md";
import DeleteConfirmationDialog from "./DeleteConfirmationDialog";
import NoteDialog from "./NoteDialog";
import CensoredText from "./CensoredText";
import { TextNote } from "@/models/TextNote";
import { Tag } from "@/models/Tag";
import { MenuContent, MenuItem, MenuRoot, MenuTrigger } from "./ui/menu";
import { toast } from "react-toastify";
import LinkifyModule from "react-linkify";
const Linkify = (LinkifyModule as unknown as { default?: typeof LinkifyModule }).default || LinkifyModule;
import { HiOutlineDotsVertical } from "react-icons/hi";

interface NoteItemProps {
  note: TextNote;
  tags?: Tag[];
  selectedTagIds?: string[];
  onTagClick?: (tagId: string) => void;
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
  handleDeleteNote: (docId: string) => Promise<void>;
  handleUpdateNote: (
    docId: string,
    values: { text: string; title: string; tags?: string[] }
  ) => Promise<boolean | void>;
}

const renderLinks = (href: string, text: string, key: number) => (
  <Link
    key={key}
    href={href}
    color="blue.400"
    target="_blank"
    fontStyle="oblique"
    border="none"
    boxShadow="none"
    _hover={{
      color: "blue.solid",
      transition: "all 0.2s ease-in-out",
      textDecorationColor: "blue.solid",
    }}
  >
    {text}
  </Link>
);

const NoteItem: React.FC<NoteItemProps> = ({
  note,
  tags = [],
  selectedTagIds = [],
  onTagClick,
  onCreateTag,
  handleDeleteNote,
  handleUpdateNote,
}) => {
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const copyToClipboard = (content: string) => {
    navigator.clipboard
      .writeText(content)
      .then(() => toast.success("Content copied to clipboard!"))
      .catch(() => toast.error("Failed to copy content."));
  };

  return (
    <GridItem
      minH={0}
      minW={0}
      flex={1}
      border="1px"
      borderRadius="md"
      boxShadow="md"
      p={4}
    >
      <VStack h="200px">
        <HStack
          gap={6}
          w="100%"
          justifyContent="space-between"
          alignItems="start"
        >
          <VStack justifyContent="start" gap={0} alignItems="start">
            <Text fontSize={{ base: "md", lg: "xl" }} fontWeight="bold" as="h3">
              {note.title}
            </Text>

            <Text fontSize={{ base: "2xs", lg: "xs" }}>
              {new Date(note.updatedAt).toLocaleDateString("en-US", {
                day: "2-digit",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              })}
            </Text>
          </VStack>

          {/* Buttons */}
          <HStack>
            <IconButton
              variant="outline"
              size={{ base: "2xs", lg: "xs" }}
              onClick={() => setRevealed((prev) => !prev)}
              aria-label={revealed ? "Hide text" : "Reveal text"}
            >
              {revealed ? <MdVisibilityOff /> : <MdVisibility />}
            </IconButton>

            <MenuRoot>
              <MenuTrigger asChild>
                <IconButton
                  variant="outline"
                  size={{ base: "2xs", lg: "xs" }}
                  aria-label="Open menu"
                >
                  <HiOutlineDotsVertical />
                </IconButton>
              </MenuTrigger>
              <MenuContent>
                <MenuItem
                  value="copy"
                  onClick={() => copyToClipboard(note.text)}
                >
                  <MdContentCopy />
                  Copy
                </MenuItem>

                <MenuItem value="edit" onSelect={() => setIsEditDialogOpen(true)}>
                  <MdEdit />
                  Edit
                </MenuItem>

                <MenuItem
                  value="delete"
                  color="red"
                  onSelect={() => setIsDeleteDialogOpen(true)}
                >
                  <MdDelete />
                  Delete
                </MenuItem>
              </MenuContent>
            </MenuRoot>

            <NoteDialog
              open={isEditDialogOpen}
              onOpenChange={setIsEditDialogOpen}
              onSave={(values) => handleUpdateNote(note.id, values)}
              initialValues={{ title: note.title, text: note.text, tags: note.tags || [] }}
              availableTags={tags}
              onCreateTag={onCreateTag}
              title="Edit Note"
            />

            <DeleteConfirmationDialog
              open={isDeleteDialogOpen}
              onOpenChange={setIsDeleteDialogOpen}
              onDelete={() => handleDeleteNote(note.id)}
              itemName={note.title}
            />
          </HStack>
        </HStack>

        <Separator />

        <CensoredText revealed={revealed}>
          <Text
            w="100%"
            whiteSpace="pre-line"
            fontSize={{ base: "xs", lg: "sm" }}
          >
            <Linkify componentDecorator={renderLinks}>{note.text}</Linkify>
          </Text>
        </CensoredText>

        {note.tags && note.tags.length > 0 && (
          <Flex wrap="wrap" gap={1} w="100%" pt={1}>
            {note.tags
              .map((id) => tags.find((t) => t.id === id))
              .filter((t): t is Tag => !!t)
              .map((tag) => {
                const isSelected = selectedTagIds.includes(tag.id);
                return onTagClick ? (
                  <Badge
                    key={tag.id}
                    asChild
                    size="xs"
                    px={1.5}
                    borderRadius="full"
                    cursor="pointer"
                    variant={isSelected ? "solid" : "subtle"}
                    style={{
                      backgroundColor: isSelected ? tag.color || "#3182ce" : undefined,
                      color: isSelected ? "#fff" : tag.color || "#3182ce",
                    }}
                    onClick={() => onTagClick(tag.id)}
                  >
                    <button type="button" aria-pressed={isSelected}>
                      {tag.name}
                    </button>
                  </Badge>
                ) : (
                  <Badge
                    key={tag.id}
                    size="xs"
                    px={1.5}
                    borderRadius="full"
                    variant={isSelected ? "solid" : "subtle"}
                    style={{
                      backgroundColor: isSelected ? tag.color || "#3182ce" : undefined,
                      color: isSelected ? "#fff" : tag.color || "#3182ce",
                    }}
                  >
                    {tag.name}
                  </Badge>
                );
              })}
          </Flex>
        )}
      </VStack>
    </GridItem>
  );
};

export default NoteItem;
