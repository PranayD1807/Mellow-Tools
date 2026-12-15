import bookmarkApi from "@/api/modules/bookmarks.api";
import tagsApi from "@/api/modules/tags.api";
import { matchesTagFilter, mergeTags } from "@/helper/tag.helper";
import { useAvailableTags } from "@/hooks/useAvailableTags";
import { useIterativeSearch } from "@/hooks/useIterativeSearch";
import BookmarkDialog from "@/components/BookmarkDialog";
import BookmarksGrid from "@/components/BookmarksGrid";
import SearchingLoader from "@/components/SearchingLoader";
import NoItems from "@/components/NoItems";
import { Button } from "@/components/ui/button";
import { Bookmark, CreateBookmarkData } from "@/models/Bookmark";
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

const Bookmarks = () => {
  const isLoggedIn = useSelector((state: RootState) => state.user.isLoggedIn);
  const [searchInput, setSearchInput] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const { tags, setTags, tagLoadError, tagLoadVersion, retryTagLoad } = useAvailableTags(isLoggedIn);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const navigate = useNavigate();
  const logoKey = import.meta.env.VITE_LOGO_DEV_KEY;

  const tagMap = useMemo(
    () => new Map(tags.map((t) => [t.id, t])),
    [tags]
  );

  const fetchBookmarksCallback = useCallback((page: number, limit: number, signal?: AbortSignal) => {
    return bookmarkApi.getAll({ page, limit, tags: selectedTagIds }, signal);
  }, [selectedTagIds]);

  const filterFunction = useCallback((item: Bookmark, query: string) => {
    const lowerQuery = query.toLowerCase();
    const matchesTag = (item.tags || []).some((tagId) =>
      tagMap.get(tagId)?.name?.toLowerCase().includes(lowerQuery)
    );
    return !!(
      (item.label && item.label.toLowerCase().includes(lowerQuery)) ||
      (item.note && item.note.toLowerCase().includes(lowerQuery)) ||
      (item.url && item.url.toLowerCase().includes(lowerQuery)) ||
      matchesTag
    );
  }, [tagMap]);

  const {
    items: bookmarks,
    setItems: setBookmarks,
    refresh: refreshBookmarks,
    loading,
    isSearching,
    isCurrentSearch,
    currentPage,
    hasMore,
    hasPrev,
    nextPage,
    prevPage,
  } = useIterativeSearch<Bookmark>({
    fetchFunction: fetchBookmarksCallback,
    searchQuery: searchTerm,
    filterFunction,
    pageSize: 40,
    enabled: isLoggedIn,
    resetKey: tagLoadVersion,
  });

  useEffect(() => {
    if (!isLoggedIn) {
      setBookmarks([]);
      setSearchInput("");
      setSearchTerm("");
      setSelectedTagIds([]);
    }
  }, [isLoggedIn, setBookmarks]);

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

  const fetchLogoUrl = async (url: string): Promise<string | null> => {
    try {
      const domain = new URL(url).hostname;
      return `https://img.logo.dev/${domain}?token=${logoKey}`;
    } catch (error) {
      console.error("Error fetching logo URL:", error);
      return null;
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      const res = await bookmarkApi.delete(docId);
      if (res.err) {
        toast.error(res.err.message);
      } else {
        setBookmarks((prevItems) =>
          prevItems.filter((item) => item.id !== docId)
        );
        toast.success("Bookmark deleted successfully!");
      }
    } catch (error) {
      console.error("Failed to delete bookmark", error);
    }
  };

  const handleBookmarkSearch = () => {
    setSearchTerm(searchInput);
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleBookmarkSearch();
    }
  };

  const matchesActiveFilters = useCallback(
    (item: Bookmark) =>
      matchesTagFilter(item.tags, selectedTagIds) &&
      (!searchTerm.trim() || filterFunction(item, searchTerm)),
    [selectedTagIds, searchTerm, filterFunction]
  );

  const handleCreateBookmark = async (values: Partial<CreateBookmarkData>): Promise<boolean> => {
    try {
      const logoUrl = await fetchLogoUrl(values.url || "");
      const dataWithLogo = values;

      if (logoUrl) {
        dataWithLogo.logoUrl = logoUrl;
      }

      const res = await bookmarkApi.create(dataWithLogo);
      if (res.status === "error") {
        toast.error(res.err?.message || "Something went wrong");
        return false;
      }
      if (res.data) {
        if (isCurrentSearch()) {
          if (matchesActiveFilters(res.data)) {
            setBookmarks((prevItems) => [res.data!, ...prevItems]);
          }
        } else {
          refreshBookmarks();
        }
        toast.success("Bookmark added successfully!");
        return true;
      }
      return false;
    } catch (error) {
      console.error("Error adding bookmark:", error);
      toast.error("Something went wrong");
      return false;
    }
  };

  const handleUpdate = async (docId: string, values: Partial<CreateBookmarkData>): Promise<boolean> => {
    try {
      const logoUrl = await fetchLogoUrl(values.url || "");
      const dataWithLogo = values;

      if (logoUrl) {
        dataWithLogo.logoUrl = logoUrl;
      }

      const res = await bookmarkApi.update(docId, dataWithLogo);
      if (res.status === "error") {
        toast.error(res.err?.message || "Something went wrong");
        return false;
      }
      if (res.data) {
        toast.success("Bookmark updated successfully!");
        const updated = res.data;
        if (isCurrentSearch()) {
          setBookmarks((prevItems) =>
            prevItems.flatMap((item) =>
              item.id !== docId ? [item] : matchesActiveFilters(updated) ? [updated] : []
            )
          );
        } else {
          refreshBookmarks();
        }
        return true;
      }
      return false;
    } catch (error) {
      console.error("Error updating bookmark:", error);
      toast.error("Something went wrong");
      return false;
    }
  };

  return (
    <>
      <SEO
        title="Bookmarks"
        description="Save, update, and manage your favorite links easily. Keep your bookmarks organized and accessible in one place."
        keywords="bookmarks, save links, organize bookmarks, favorite links, manage bookmarks"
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
                onClick={handleBookmarkSearch}
                variant="subtle"
                width="auto"
              >
                <IoSearch />
              </IconButton>
            </Flex>
            {/* Add Bookmark & Filter Buttons */}
            <HStack width={{ base: "100%", md: "auto" }} gap={2} wrap="nowrap">
              <Box flex={{ base: 1, md: "initial" }}>
                <BookmarkDialog
                  children={
                    <Button colorScheme="teal" width={{ base: "100%", md: "auto" }}>
                      <HiViewGridAdd /> Add Bookmark
                    </Button>
                  }
                  availableTags={tags}
                  onCreateTag={handleCreateTag}
                  onSave={handleCreateBookmark}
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
            <Button
              size="xs"
              variant="ghost"
              onClick={() => setSelectedTagIds([])}
            >
              Clear
            </Button>
          </Flex>
        )}
        {/* Bookmark Grid */}
        {loading && bookmarks.length === 0 && (
          <Flex justify="center" align="center" height="60vh">
            <VStack gap={6}>
              <SearchingLoader isSearching={isSearching} text="Loading bookmarks..." />
            </VStack>
          </Flex>
        )}

        {!loading && bookmarks.length === 0 && !isSearching && <NoItems text="bookmarks" />}

        {bookmarks.length > 0 && (
          <>
            <BookmarksGrid
              handleUpdateBookmark={handleUpdate}
              bookmarks={bookmarks}
              tags={tags}
              selectedTagIds={selectedTagIds}
              onTagClick={handleToggleTagFilter}
              onCreateTag={handleCreateTag}
              handleDeleteBookmark={handleDelete}
            />
            <SearchingLoader isSearching={isSearching} />
          </>
        )}

        {/* Pagination Controls */}
        {isLoggedIn && (bookmarks.length > 0 || hasPrev) && !isSearching && (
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

export default Bookmarks;
