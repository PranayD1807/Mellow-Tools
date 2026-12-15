import noteApi from "@/api/modules/note.api";
import tagsApi from "@/api/modules/tags.api";
import { matchesTagFilter, mergeTags } from "@/helper/tag.helper";
import { useAvailableTags } from "@/hooks/useAvailableTags";
import { useIterativeSearch } from "@/hooks/useIterativeSearch";
import NoItems from "@/components/NoItems";
import NoteDialog from "@/components/NoteDialog";
import NotesGrid from "@/components/NotesGrid";
import SearchingLoader from "@/components/SearchingLoader";
import { Button } from "@/components/ui/button";
import { TextNote, CreateTextNoteData } from "@/models/TextNote";
import { Tag } from "@/models/Tag";
import {
  Badge,
  Box,
  Flex,
  HStack,
  IconButton,
  Input,
  Text,
  VStack,
} from "@chakra-ui/react";
import { useState, useCallback, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import SEO from "@/components/SEO";
import { HiViewGridAdd } from "react-icons/hi";
import { IoSearch } from "react-icons/io5";
import { MdFilterList, MdSettings } from "react-icons/md";
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";

const Notes = () => {
  const isLoggedIn = useSelector((state: RootState) => state.user.isLoggedIn);
  const [searchInput, setSearchInput] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const { tags, setTags, tagLoadError, tagLoadVersion, retryTagLoad } = useAvailableTags(isLoggedIn);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const navigate = useNavigate();

  const tagMap = useMemo(
    () => new Map(tags.map((t) => [t.id, t])),
    [tags]
  );

  const fetchNotesCallback = useCallback((page: number, limit: number, signal?: AbortSignal) => {
    return noteApi.getAll({ page, limit, tags: selectedTagIds }, signal);
  }, [selectedTagIds]);

  const filterFunction = useCallback((note: TextNote, query: string) => {
    const lowerQuery = query.toLowerCase();
    const matchesTag = (note.tags || []).some((tagId) =>
      tagMap.get(tagId)?.name?.toLowerCase().includes(lowerQuery)
    );
    return !!(
      (note.title && note.title.toLowerCase().includes(lowerQuery)) ||
      (note.text && note.text.toLowerCase().includes(lowerQuery)) ||
      matchesTag
    );
  }, [tagMap]);

  const {
    items: notes,
    setItems: setNotes,
    refresh: refreshNotes,
    loading,
    isSearching,
    isCurrentSearch,
    currentPage,
    hasMore,
    hasPrev,
    nextPage,
    prevPage,
  } = useIterativeSearch<TextNote>({
    fetchFunction: fetchNotesCallback,
    searchQuery: searchTerm,
    filterFunction,
    pageSize: 20,
    enabled: isLoggedIn,
    resetKey: tagLoadVersion,
  });

  useEffect(() => {
    if (!isLoggedIn) {
      setNotes([]);
      setSearchInput("");
      setSearchTerm("");
      setSelectedTagIds([]);
    }
  }, [isLoggedIn, setNotes]);

  const handleCreateTag = async (name: string, color: string): Promise<Tag | null> => {
    const res = await tagsApi.create({ name, color });
    if (res.status === "error") {
      toast.error(res.err?.message || "Failed to create tag");
      return null;
    }
    if (res.data) {
      setTags((prev) => mergeTags([res.data!], prev));
      toast.success("Tag created!");
      return res.data;
    }
    return null;
  };

  const handleToggleTagFilter = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchInput(e.target.value);
  };

  const matchesActiveFilters = useCallback(
    (note: TextNote) =>
      matchesTagFilter(note.tags, selectedTagIds) &&
      (!searchTerm.trim() || filterFunction(note, searchTerm)),
    [selectedTagIds, searchTerm, filterFunction]
  );

  const handleCreateNote = async (
    data: Partial<CreateTextNoteData>
  ): Promise<boolean> => {
    try {
      const res = await noteApi.create(data);
      if (res.status === "error") {
        toast.error(res.err?.message || "Something went wrong");
        return false;
      }
      if (res.data) {
        if (isCurrentSearch()) {
          if (matchesActiveFilters(res.data)) {
            setNotes((prevItems) => [res.data!, ...prevItems]);
          }
        } else {
          refreshNotes();
        }
        toast.success("Note added successfully!");
        return true;
      }
      return false;
    } catch (error) {
      console.error("Error adding note:", error);
      toast.error("Something went wrong");
      return false;
    }
  };

  const handleUpdate = async (docId: string, values: Partial<CreateTextNoteData>): Promise<boolean> => {
    try {
      const res = await noteApi.update(docId, values);
      if (res.status === "error") {
        toast.error(res.err?.message || "Something went wrong");
        return false;
      }
      if (res.data) {
        toast.success("Note updated successfully!");
        const updated = res.data;
        if (isCurrentSearch()) {
          setNotes((prevItems) =>
            prevItems.flatMap((item) =>
              item.id !== docId ? [item] : matchesActiveFilters(updated) ? [updated] : []
            )
          );
        } else {
          refreshNotes();
        }
        return true;
      }
      return false;
    } catch (error) {
      console.error("Error updating note:", error);
      toast.error("Something went wrong");
      return false;
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      const res = await noteApi.delete(docId);
      if (res.err) {
        toast.error(res.err.message);
      } else {
        setNotes((prevItems) => prevItems.filter((item) => item.id !== docId));
        toast.success("Text Note deleted successfully!");
      }
    } catch (error) {
      console.error("Failed to delete note", error);
    }
  };

  const handleNoteSearch = () => {
    setSearchTerm(searchInput);
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleNoteSearch();
    }
  };

  return (
    <>
      <SEO
        title="Notes"
        description="Create, update, and manage your notes effortlessly. Keep your ideas and important information organized in one place."
        keywords="notes, create notes, update notes, manage notes, organize notes"
      />

      <Flex
        direction="column"
        p={4}
        alignItems="center"
        gap={6}
        w="100%"
        mt={4}
      >
        {isLoggedIn && (
          <Flex
            direction={{ base: "column", md: "row" }}
            justify="space-between"
            align="center"
            mb={4}
            width={{ base: "95%", sm: "85%", md: "80%", lg: "65%" }}
            gap={3}
          >
            {/* Search Input */}
            <Flex
              direction="row"
              width={{ base: "100%", md: "auto" }}
              flex={{ md: 1 }}
              align="center"
            >
              <Input
                placeholder="Search..."
                value={searchInput}
                onChange={handleSearchChange}
                onKeyDown={handleKeyPress}
                flex="1"
                mr={4}
              />
              <IconButton
                aria-label="Search"
                onClick={handleNoteSearch}
                variant="subtle"
                width="auto"
              >
                <IoSearch />
              </IconButton>
            </Flex>
            {/* Add Note & Filter Buttons */}
            <HStack width={{ base: "100%", md: "auto" }} gap={2} wrap="nowrap">
              <Box flex={{ base: 1, md: "initial" }}>
                <NoteDialog
                  children={
                    <Button colorScheme="teal" width={{ base: "100%", md: "auto" }}>
                      <HiViewGridAdd /> Add Note
                    </Button>
                  }
                  availableTags={tags}
                  onCreateTag={handleCreateTag}
                  onSave={handleCreateNote}
                />
              </Box>
              <MenuRoot closeOnSelect={false}>
                <MenuTrigger asChild>
                  <Button variant={selectedTagIds.length > 0 ? "solid" : "outline"}>
                    <MdFilterList />
                    Filter{selectedTagIds.length > 0 ? ` (${selectedTagIds.length})` : ""}
                  </Button>
                </MenuTrigger>
                <MenuContent maxH="260px" overflowY="auto">
                  <MenuItem value="manage-tags" onSelect={() => navigate("/tags")}>
                    <HStack gap={2}>
                      <MdSettings />
                      <Text fontSize="sm">Manage Tags</Text>
                    </HStack>
                  </MenuItem>
                  <MenuSeparator />
                  {tags.length === 0 && !tagLoadError ? (
                    <MenuItem value="empty" disabled>
                      <Text fontSize="sm" color="fg.muted">No tags yet</Text>
                    </MenuItem>
                  ) : (
                    tags.map((tag) => {
                      const isSelected = selectedTagIds.includes(tag.id);
                      return (
                        <MenuItem
                          key={tag.id}
                          value={tag.id}
                          onSelect={() => handleToggleTagFilter(tag.id)}
                        >
                          <HStack gap={2} w="full" justify="space-between">
                            <HStack gap={2}>
                              <Box
                                w="10px"
                                h="10px"
                                borderRadius="full"
                                bg={tag.color || "#3182ce"}
                              />
                              <Text fontSize="sm">{tag.name}</Text>
                            </HStack>
                            {isSelected && <Text fontSize="xs" fontWeight="bold">✓</Text>}
                          </HStack>
                        </MenuItem>
                      );
                    })
                  )}
                </MenuContent>
              </MenuRoot>
            </HStack>
          </Flex>
        )}

        {isLoggedIn && tagLoadError && (
          <HStack>
            <Text role="alert">Could not load tags. {tagLoadError}</Text>
            <Button size="sm" variant="outline" onClick={retryTagLoad}>Retry tags</Button>
          </HStack>
        )}

        {isLoggedIn && selectedTagIds.length > 0 && (
          <Flex
            wrap="wrap"
            gap={2}
            align="center"
            justify="center"
            width={{ base: "85%", sm: "70%", md: "60%" }}
          >
            {selectedTagIds
              .map((id) => tagMap.get(id))
              .filter((tag): tag is Tag => !!tag)
              .map((tag) => (
                <Badge
                  key={tag.id}
                  asChild
                  px={2.5}
                  py={1}
                  borderRadius="full"
                  cursor="pointer"
                  variant="solid"
                  style={{ backgroundColor: tag.color || "#3182ce", color: "#fff" }}
                  onClick={() => handleToggleTagFilter(tag.id)}
                >
                  <button type="button">{tag.name} ×</button>
                </Badge>
              ))}
            <Button size="xs" variant="ghost" onClick={() => setSelectedTagIds([])}>
              Clear
            </Button>
          </Flex>
        )}
        {/* Notes Grid */}
        {loading && notes.length === 0 && (
          <Flex justify="center" align="center" height="60vh">
            <VStack gap={6}>
              <SearchingLoader isSearching={isSearching} text="Loading notes..." />
            </VStack>
          </Flex>
        )}

        {!loading && notes.length === 0 && !isSearching && <NoItems text="notes" />}

        {notes.length > 0 && (
          <>
            <NotesGrid
              handleUpdateNote={handleUpdate}
              notes={notes}
              tags={tags}
              selectedTagIds={selectedTagIds}
              onTagClick={handleToggleTagFilter}
              onCreateTag={handleCreateTag}
              handleDeleteNote={handleDelete}
            />
            <SearchingLoader isSearching={isSearching} />
          </>
        )}

        {/* Pagination Controls */}
        {isLoggedIn && (notes.length > 0 || hasPrev) && !isSearching && (
          <Flex justify="center" align="center" gap={4} py={6}>
            <Button
              onClick={prevPage}
              disabled={!hasPrev}
              variant="outline"
              size="sm"
            >
              Previous
            </Button>
            <Text fontSize="sm" fontWeight="medium">
              Page {currentPage + 1}
            </Text>
            <Button
              onClick={nextPage}
              disabled={!hasMore}
              variant="outline"
              size="sm"
              loading={loading}
            >
              Next
            </Button>
          </Flex>
        )}
      </Flex>
    </>
  );
};

export default Notes;
