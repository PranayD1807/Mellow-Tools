import textTemplateApi from "@/api/modules/textTemplates.api";
import { useAvailableTags } from "@/hooks/useAvailableTags";
import { useIterativeSearch } from "@/hooks/useIterativeSearch";
import SearchingLoader from "@/components/SearchingLoader";
import NoItems from "@/components/NoItems";
import TextTemplatesGrid from "@/components/TextTemplatesGrid";
import { Button } from "@/components/ui/button";
import { TextTemplate } from "@/models/TextTemplate";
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
import SEO from "@/components/SEO";
import { HiViewGridAdd } from "react-icons/hi";
import { IoSearch } from "react-icons/io5";
import { MdFilterList, MdSettings } from "react-icons/md";
import { MenuContent, MenuItem, MenuRoot, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";

const TextTemplates = () => {
  const isLoggedIn = useSelector((state: RootState) => state.user.isLoggedIn);
  const [searchInput, setSearchInput] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const { tags, tagLoadError, tagLoadVersion, retryTagLoad } = useAvailableTags(isLoggedIn);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);

  const navigate = useNavigate();

  const tagMap = useMemo(
    () => new Map(tags.map((t) => [t.id, t])),
    [tags]
  );

  const fetchTemplatesCallback = useCallback((page: number, limit: number, signal?: AbortSignal) => {
    return textTemplateApi.getAll({ page, limit, tags: selectedTagIds }, signal);
  }, [selectedTagIds]);

  const filterFunction = useCallback((item: TextTemplate, query: string) => {
    const lowerQuery = query.toLowerCase();
    const matchesTag = (item.tags || []).some((tagId) =>
      tagMap.get(tagId)?.name?.toLowerCase().includes(lowerQuery)
    );
    return !!(
      (item.title && item.title.toLowerCase().includes(lowerQuery)) ||
      (item.content && item.content.toLowerCase().includes(lowerQuery)) ||
      matchesTag
    );
  }, [tagMap]);

  const {
    items: templates,
    setItems: setTemplates,
    loading,
    isSearching,
    currentPage,
    hasMore,
    hasPrev,
    nextPage,
    prevPage,
  } = useIterativeSearch<TextTemplate>({
    fetchFunction: fetchTemplatesCallback,
    searchQuery: searchTerm,
    filterFunction,
    pageSize: 20,
    enabled: isLoggedIn,
    resetKey: tagLoadVersion,
  });

  useEffect(() => {
    if (!isLoggedIn) {
      setTemplates([]);
      setSearchInput("");
      setSearchTerm("");
      setSelectedTagIds([]);
    }
  }, [isLoggedIn, setTemplates]);

  const handleToggleTagFilter = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchInput(e.target.value);
  };

  const handleDelete = async (templateId: string) => {
    try {
      const res = await textTemplateApi.delete(templateId);
      if (res.err) {
        toast.error(res.err.message);
      } else {
        setTemplates((prevTemplates) =>
          prevTemplates.filter((template) => template.id !== templateId)
        );
        toast.success("Template deleted successfully!");
      }
    } catch (error) {
      console.error("Failed to delete text template", error);
    }
  };

  const handleAddTemplate = () => {
    navigate("/text-templates/create");
  };

  const handleTemplateSearch = () => {
    setSearchTerm(searchInput);
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleTemplateSearch();
    }
  };

  return (
    <>
      <SEO
        title="Text Templates"
        description="Create, update, and manage text templates efficiently. Organize your text templates in one place."
        keywords="text templates, create template, update template, manage templates, organize text templates"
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
                onClick={handleTemplateSearch}
                variant="subtle"
                width="auto"
              >
                <IoSearch />
              </IconButton>
            </Flex>
            {/* Add Text Template & Filter Buttons */}
            <HStack width={{ base: "100%", md: "auto" }} gap={2} wrap="nowrap">
              <Button colorScheme="teal" flex={{ base: 1, md: "initial" }} onClick={handleAddTemplate}>
                <HiViewGridAdd /> Add Text Template
              </Button>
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
        {/* Text Template Grid */}
        {loading && templates.length === 0 && (
          <Flex justify="center" align="center" height="60vh">
            <VStack gap={6}>
              <SearchingLoader isSearching={isSearching} text="Loading templates..." />
            </VStack>
          </Flex>
        )}

        {!loading && templates.length === 0 && !isSearching && <NoItems text="templates" />}

        {templates.length > 0 && (
          <>
            <TextTemplatesGrid
              templates={templates}
              tags={tags}
              selectedTagIds={selectedTagIds}
              onTagClick={handleToggleTagFilter}
              handleDeleteTemplate={handleDelete}
            />
            <SearchingLoader isSearching={isSearching} />

            {/* Pagination Controls */}
            {isLoggedIn && templates.length > 0 && !isSearching && (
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
          </>
        )}
      </Flex>
    </>
  );
};

export default TextTemplates;
