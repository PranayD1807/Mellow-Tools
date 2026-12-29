import { useCallback, useEffect, useMemo, useState } from "react";
import { Flex, Heading, HStack, Text, VStack } from "@chakra-ui/react";
import { FaBookOpen, FaFeatherAlt } from "react-icons/fa";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";

import diaryApi from "@/api/modules/diary.api";
import tagsApi from "@/api/modules/tags.api";
import DiaryCalendarView from "@/components/DiaryCalendarView";
import DiaryEntriesGrid from "@/components/DiaryEntriesGrid";
import DiaryEntryDialog, { DiaryEntryFormValues } from "@/components/DiaryEntryDialog";
import DiaryFiltersToolbar, {
  DiarySortOrder,
  DiaryViewMode,
} from "@/components/DiaryFiltersToolbar";
import NoItems from "@/components/NoItems";
import SearchingLoader from "@/components/SearchingLoader";
import SEO from "@/components/SEO";
import { Button } from "@/components/ui/button";
import { getTodayDateKey } from "@/helper/date.helper";
import { mergeTags } from "@/helper/tag.helper";
import { useAvailableTags } from "@/hooks/useAvailableTags";
import { useIterativeSearch } from "@/hooks/useIterativeSearch";
import { DiaryEntry } from "@/models/DiaryEntry";
import { Tag } from "@/models/Tag";
import { RootState } from "@/store/store";

const Diary = () => {
  const isLoggedIn = useSelector((state: RootState) => state.user.isLoggedIn);
  const [viewMode, setViewMode] = useState<DiaryViewMode>("list");
  const [searchInput, setSearchInput] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortOrder, setSortOrder] = useState<DiarySortOrder>("-entryDate");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createDefaultDate, setCreateDefaultDate] = useState<string>(getTodayDateKey());
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string | null>(null);
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);

  const { tags, setTags, tagLoadError, tagLoadVersion, retryTagLoad } = useAvailableTags(isLoggedIn);

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const fetchEntriesCallback = useCallback(
    (page: number, limit: number, signal?: AbortSignal) => {
      return diaryApi.getAll(
        {
          page,
          limit,
          sort: sortOrder,
          tags: selectedTagIds,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
        },
        signal
      );
    },
    [sortOrder, selectedTagIds, dateFrom, dateTo]
  );

  const filterFunction = useCallback(
    (entry: DiaryEntry, query: string) => {
      const lowerQuery = query.toLowerCase();
      const matchesTag = (entry.tags || []).some((tagId) =>
        tagMap.get(tagId)?.name?.toLowerCase().includes(lowerQuery)
      );
      return !!(
        (entry.title && entry.title.toLowerCase().includes(lowerQuery)) ||
        (entry.content && entry.content.toLowerCase().includes(lowerQuery)) ||
        matchesTag
      );
    },
    [tagMap]
  );

  const {
    items: entries,
    setItems: setEntries,
    refresh: refreshEntries,
    loading,
    isSearching,
    currentPage,
    hasMore,
    hasPrev,
    nextPage,
    prevPage,
  } = useIterativeSearch<DiaryEntry>({
    fetchFunction: fetchEntriesCallback,
    searchQuery: searchTerm,
    filterFunction,
    pageSize: 20,
    enabled: isLoggedIn,
    resetKey: tagLoadVersion,
  });

  useEffect(() => {
    if (!isLoggedIn) {
      setEntries([]);
      setSearchInput("");
      setSearchTerm("");
      setSelectedTagIds([]);
      setDateFrom("");
      setDateTo("");
    }
  }, [isLoggedIn, setEntries]);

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

  const handleCreateEntry = async (values: DiaryEntryFormValues): Promise<boolean> => {
    const res = await diaryApi.create(values);
    if (res.status === "error") {
      toast.error(res.err?.message || "Failed to create diary entry");
      return false;
    }
    if (res.data) {
      refreshEntries();
      setCalendarRefreshKey((k) => k + 1);
      toast.success("Diary entry added!");
      return true;
    }
    return false;
  };

  const handleUpdateEntry = async (
    id: string,
    values: DiaryEntryFormValues
  ): Promise<boolean> => {
    const res = await diaryApi.update(id, values);
    if (res.status === "error") {
      toast.error(res.err?.message || "Failed to update diary entry");
      return false;
    }
    if (res.data) {
      refreshEntries();
      setCalendarRefreshKey((k) => k + 1);
      toast.success("Diary entry updated!");
      return true;
    }
    return false;
  };

  const handleDeleteEntry = async (id: string): Promise<boolean> => {
    const res = await diaryApi.delete(id);
    if (res.status === "error") {
      toast.error(res.err?.message || "Failed to delete diary entry");
      return false;
    }
    refreshEntries();
    setCalendarRefreshKey((k) => k + 1);
    toast.success("Diary entry deleted!");
    return true;
  };

  const handleClearAllFilters = () => {
    setSearchInput("");
    setSearchTerm("");
    setSelectedTagIds([]);
    setDateFrom("");
    setDateTo("");
  };

  const hasActiveFilters =
    !!searchTerm.trim() ||
    selectedTagIds.length > 0 ||
    (viewMode === "list" && (!!dateFrom || !!dateTo));

  return (
    <>
      <SEO
        title="Diary"
        description="Private end-to-end encrypted daily journal with calendar view and custom tags."
        keywords="diary, journal, encrypted diary, calendar journal, Mellow Tools"
        url="https://mellow-tools.vercel.app/diary"
      />
      <Flex
        direction="column"
        px={{ base: 4, md: 8 }}
        py={6}
        gap={6}
        w="100%"
        maxW="1320px"
        mx="auto"
      >
        <Flex justifyContent="space-between" alignItems="center" wrap="wrap" gap={4}>
          <HStack gap={3.5}>
            <Flex
              w={11}
              h={11}
              alignItems="center"
              justifyContent="center"
              borderRadius="xl"
              bg={{ base: "gray.100", _dark: "whiteAlpha.100" }}
              color="fg"
              fontSize="xl"
              borderWidth="1px"
              borderColor={{ base: "gray.200", _dark: "whiteAlpha.200" }}
            >
              <FaBookOpen />
            </Flex>
            <VStack alignItems="start" gap={0}>
              <Heading size="xl" fontWeight="extrabold" letterSpacing="tight">
                Diary
              </Heading>
              <Text fontSize="sm" color="fg.muted">
                Private, end-to-end encrypted daily journaling
              </Text>
            </VStack>
          </HStack>

          <Button
            size="md"
            borderRadius="xl"
            px={5}
            fontWeight="semibold"
            flexShrink={0}
            onClick={() => {
              setCreateDefaultDate(
                viewMode === "calendar" && calendarSelectedDate
                  ? calendarSelectedDate
                  : getTodayDateKey()
              );
              setCreateDialogOpen(true);
            }}
          >
            <FaFeatherAlt />
            {viewMode === "calendar" && calendarSelectedDate
              ? `New Entry · ${new Date(`${calendarSelectedDate}T00:00:00.000Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })}`
              : "New Entry"}
          </Button>
        </Flex>

        <DiaryFiltersToolbar
          viewMode={viewMode}
          onViewModeChange={(mode) => {
            setViewMode(mode);
            if (mode === "list") {
              setCalendarSelectedDate(null);
            }
          }}
          searchInput={searchInput}
          onSearchInputChange={setSearchInput}
          onSearchSubmit={() => setSearchTerm(searchInput.trim())}
          tags={tags}
          selectedTagIds={selectedTagIds}
          onToggleTagFilter={handleToggleTagFilter}
          onClearTagFilters={() => setSelectedTagIds([])}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateRangeChange={(from, to) => {
            setDateFrom(from);
            setDateTo(to);
          }}
          sortOrder={sortOrder}
          onSortOrderChange={setSortOrder}
          onClearAllFilters={handleClearAllFilters}
          hasActiveFilters={hasActiveFilters}
        />

        {isLoggedIn && tagLoadError && (
          <HStack>
            <Text role="alert" fontSize="sm" color="red.400">
              Could not load tags. {tagLoadError}
            </Text>
            <Button size="sm" variant="outline" onClick={retryTagLoad}>
              Retry tags
            </Button>
          </HStack>
        )}

        {viewMode === "calendar" ? (
          <DiaryCalendarView
            tags={tags}
            selectedTagIds={selectedTagIds}
            searchTerm={searchTerm}
            sortOrder={sortOrder}
            onTagClick={handleToggleTagFilter}
            onCreateTag={handleCreateTag}
            onUpdateEntry={handleUpdateEntry}
            onDeleteEntry={handleDeleteEntry}
            onSelectedDateChange={setCalendarSelectedDate}
            refreshKey={calendarRefreshKey}
          />
        ) : (
          <>
            {(loading || isSearching) && entries.length === 0 && !hasPrev && (
              <Flex justify="center" align="center" height="60vh">
                <VStack gap={6}>
                  <SearchingLoader
                    isSearching={isSearching}
                    text="Loading diary entries..."
                  />
                </VStack>
              </Flex>
            )}

            {!loading && !isSearching && entries.length === 0 && !hasPrev && (
              <NoItems text="diary entries" />
            )}

            {(entries.length > 0 || hasPrev) && (
              <>
                <DiaryEntriesGrid
                  entries={entries}
                  tags={tags}
                  selectedTagIds={selectedTagIds}
                  onTagClick={handleToggleTagFilter}
                  onCreateTag={handleCreateTag}
                  onUpdate={handleUpdateEntry}
                  onDelete={handleDeleteEntry}
                  currentPage={currentPage}
                  hasMore={hasMore}
                  hasPrev={hasPrev}
                  nextPage={nextPage}
                  prevPage={prevPage}
                  loading={loading}
                />
                <SearchingLoader isSearching={isSearching} />
              </>
            )}
          </>
        )}

        <DiaryEntryDialog
          open={createDialogOpen}
          onOpenChange={setCreateDialogOpen}
          title="New Diary Entry"
          initialValues={{ entryDate: createDefaultDate }}
          availableTags={tags}
          onCreateTag={handleCreateTag}
          onSave={handleCreateEntry}
        />
      </Flex>
    </>
  );
};

export default Diary;
