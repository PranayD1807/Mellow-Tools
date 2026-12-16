import React from "react";
import {
  Badge,
  Flex,
  Text,
  IconButton,
  LinkOverlay,
  LinkBox,
  VStack,
} from "@chakra-ui/react";
import { MdEdit, MdDelete } from "react-icons/md";
import DeleteConfirmationDialog from "./DeleteConfirmationDialog";

import { Bookmark, CreateBookmarkData } from "@/models/Bookmark";
import { Tag } from "@/models/Tag";
import BookmarkDialog from "./BookmarkDialog";
import { MenuContent, MenuItem, MenuRoot, MenuTrigger } from "./ui/menu";
import { HiOutlineDotsVertical } from "react-icons/hi";
import { Avatar } from "./ui/avatar";
import { Tooltip } from "./ui/tooltip";

interface BookmarksGridProps {
  bookmarks: Bookmark[];
  tags?: Tag[];
  selectedTagIds?: string[];
  onTagClick?: (tagId: string) => void;
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
  handleDeleteBookmark: (docId: string) => Promise<void>;
  handleUpdateBookmark: (
    docId: string,
    values: CreateBookmarkData
  ) => Promise<boolean | void>;
}

const BookmarksGrid: React.FC<BookmarksGridProps> = ({
  bookmarks,
  tags = [],
  selectedTagIds = [],
  onTagClick,
  onCreateTag,
  handleDeleteBookmark,
  handleUpdateBookmark,
}) => {
  const [editingBookmark, setEditingBookmark] = React.useState<Bookmark | null>(null);
  const [deletingBookmark, setDeletingBookmark] = React.useState<Bookmark | null>(null);

  const tagMap = React.useMemo(
    () => new Map(tags.map((t) => [t.id, t])),
    [tags]
  );

  return (
    <Flex
      wrap="wrap"
      gap={5}
      p={4}
      justify={{ base: "center", md: "start" }}
      w="full"
    >
      {bookmarks.map((bookmark) => (
        <LinkBox
          as={Flex}
          key={bookmark.id}
          border="1px"
          w={{ base: "125px", md: "155px" }}
          minH={{ base: "125px", md: "155px" }}
          borderRadius="md"
          boxShadow="md"
          p={3}
          pos="relative"
          _hover={{ "& > button": { opacity: 1 } }}
        >
          <Tooltip content={bookmark.note} disabled={!bookmark.note}>
            <VStack
              gap={{ base: 2, md: 2 }}
              w="full"
              alignItems="center"
              justifyContent="center"
            >
              <Avatar
                name={bookmark.label}
                size={{ base: "xl", md: "2xl" }}
                src={bookmark.logoUrl}
              />

              <LinkOverlay href={bookmark.url} target="_blank">
                <Text
                  fontSize={{ base: "xs", lg: "sm" }}
                  overflow="hidden"
                  textOverflow="ellipsis"
                  w={{ base: "90px", md: "120px" }}
                  fontWeight="semibold"
                  textAlign="center"
                  truncate
                >
                  {bookmark.label}
                </Text>
              </LinkOverlay>

              {bookmark.tags && bookmark.tags.length > 0 && (() => {
                const resolvedTags = bookmark.tags
                  .map((tagId) => tagMap.get(tagId))
                  .filter((tag): tag is Tag => !!tag);
                if (resolvedTags.length === 0) return null;
                const firstTag = resolvedTags[0];
                const extraTags = resolvedTags.slice(1);
                const isSelected = selectedTagIds.includes(firstTag.id);

                return (
                  <Flex wrap="nowrap" gap={1} justify="center" align="center" w="full" maxW={{ base: "110px", md: "135px" }} zIndex={1}>
                    {onTagClick ? (
                      <Badge
                        key={firstTag.id}
                        asChild
                        size="xs"
                        px={1.5}
                        maxW={extraTags.length > 0 ? "85px" : "120px"}
                        truncate
                        borderRadius="full"
                        cursor="pointer"
                        variant={isSelected ? "solid" : "subtle"}
                        style={{
                          backgroundColor: isSelected ? firstTag.color || "#3182ce" : undefined,
                          color: isSelected ? "#fff" : firstTag.color || "#3182ce",
                          borderColor: firstTag.color || "#3182ce",
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onTagClick(firstTag.id);
                        }}
                      >
                        <button type="button" aria-pressed={isSelected}>
                          {firstTag.name}
                        </button>
                      </Badge>
                    ) : (
                      <Badge
                        key={firstTag.id}
                        size="xs"
                        px={1.5}
                        maxW={extraTags.length > 0 ? "85px" : "120px"}
                        truncate
                        borderRadius="full"
                        variant={isSelected ? "solid" : "subtle"}
                        style={{
                          backgroundColor: isSelected ? firstTag.color || "#3182ce" : undefined,
                          color: isSelected ? "#fff" : firstTag.color || "#3182ce",
                          borderColor: firstTag.color || "#3182ce",
                        }}
                      >
                        {firstTag.name}
                      </Badge>
                    )}
                    {extraTags.length > 0 && (
                      <Tooltip content={extraTags.map((t) => t.name).join(", ")}>
                        <Badge size="xs" px={1.5} borderRadius="full" variant="outline" flexShrink={0}>
                          +{extraTags.length}
                        </Badge>
                      </Tooltip>
                    )}
                  </Flex>
                );
              })()}
            </VStack>
          </Tooltip>

          {/* Right: Menu */}
          <MenuRoot>
            <MenuTrigger asChild>
              <IconButton
                variant="ghost"
                size={{ base: "2xs", lg: "xs" }}
                aria-label="Open menu"
                pos="absolute"
                right="0px"
                top="0px"
                m="4px"
                zIndex={1}
                opacity={{ base: 1, md: 0 }}
                _focusVisible={{ opacity: 1 }}
                _expanded={{ opacity: 1 }}
                css={{
                  "@media (hover: none), (any-pointer: coarse)": {
                    opacity: 1,
                  },
                }}
                transition="opacity 0.2s ease-in-out"
              >
                <HiOutlineDotsVertical />
              </IconButton>
            </MenuTrigger>
            <MenuContent>
              <MenuItem value="edit" onSelect={() => setEditingBookmark(bookmark)}>
                <MdEdit />
                Edit
              </MenuItem>
              <MenuItem
                value="delete"
                color="red"
                onSelect={() => setDeletingBookmark(bookmark)}
              >
                <MdDelete />
                Delete
              </MenuItem>
            </MenuContent>
          </MenuRoot>
        </LinkBox>
      ))}

      {/* Edit Dialog */}
      {editingBookmark && (
        <BookmarkDialog
          open={!!editingBookmark}
          onOpenChange={(isOpen) => !isOpen && setEditingBookmark(null)}
          onSave={(values) => handleUpdateBookmark(editingBookmark.id, values)}
          initialValues={{
            label: editingBookmark.label,
            note: editingBookmark.note,
            url: editingBookmark.url,
            tags: editingBookmark.tags || [],
          }}
          availableTags={tags}
          onCreateTag={onCreateTag}
          title="Edit Bookmark"
        />
      )}

      {/* Delete Dialog */}
      {deletingBookmark && (
        <DeleteConfirmationDialog
          open={!!deletingBookmark}
          onOpenChange={(isOpen) => !isOpen && setDeletingBookmark(null)}
          onDelete={() => handleDeleteBookmark(deletingBookmark.id)}
          itemName={deletingBookmark.label}
        />
      )}
    </Flex>
  );
};

export default BookmarksGrid;
