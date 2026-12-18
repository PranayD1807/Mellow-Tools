import {
  Badge,
  Box,
  chakra,
  Flex,
  HStack,
  IconButton,
  Input,
  Text,
  VStack,
} from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import {
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { Tag } from "@/models/Tag";
import { getTodayDateKey, getUtcDateKey } from "@/helper/date.helper";
import { IoSearch } from "react-icons/io5";
import {
  MdCalendarMonth,
  MdClear,
  MdFilterList,
  MdSettings,
  MdSort,
  MdViewAgenda,
} from "react-icons/md";
import { useNavigate } from "react-router-dom";

export type DiaryViewMode = "list" | "calendar";
export type DiarySortOrder = "-entryDate" | "entryDate";

interface DiaryFiltersToolbarProps {
  viewMode: DiaryViewMode;
  onViewModeChange: (mode: DiaryViewMode) => void;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onSearchSubmit: () => void;
  tags: Tag[];
  selectedTagIds: string[];
  onToggleTagFilter: (tagId: string) => void;
  onClearTagFilters: () => void;
  dateFrom: string;
  dateTo: string;
  onDateRangeChange: (from: string, to: string) => void;
  sortOrder: DiarySortOrder;
  onSortOrderChange: (sort: DiarySortOrder) => void;
  onClearAllFilters: () => void;
  hasActiveFilters: boolean;
}

const DiaryFiltersToolbar: React.FC<DiaryFiltersToolbarProps> = ({
  viewMode,
  onViewModeChange,
  searchInput,
  onSearchInputChange,
  onSearchSubmit,
  tags,
  selectedTagIds,
  onToggleTagFilter,
  onClearTagFilters,
  dateFrom,
  dateTo,
  onDateRangeChange,
  sortOrder,
  onSortOrderChange,
  onClearAllFilters,
  hasActiveFilters,
}) => {
  const navigate = useNavigate();

  const now = new Date();
  const todayKey = getTodayDateKey();
  const weekStartDate = new Date(now);
  weekStartDate.setDate(now.getDate() - now.getDay());
  const weekStartKey = getUtcDateKey(weekStartDate);
  const monthStartKey = getUtcDateKey(
    new Date(now.getFullYear(), now.getMonth(), 1)
  );

  const activePreset =
    dateFrom === todayKey && dateTo === todayKey
      ? "today"
      : dateFrom === weekStartKey && dateTo === todayKey
      ? "week"
      : dateFrom === monthStartKey && dateTo === todayKey
      ? "month"
      : null;

  const applyPreset = (preset: "today" | "week" | "month") => {
    if (activePreset === preset) {
      onDateRangeChange("", "");
      return;
    }
    if (preset === "today") {
      onDateRangeChange(todayKey, todayKey);
    } else if (preset === "week") {
      onDateRangeChange(weekStartKey, todayKey);
    } else {
      onDateRangeChange(monthStartKey, todayKey);
    }
  };

  return (
    <VStack
      w="100%"
      alignItems="stretch"
      gap={3.5}
      p={4}
      borderRadius="2xl"
      borderWidth="1px"
      borderColor={{ base: "gray.200", _dark: "whiteAlpha.200" }}
      bg="bg.panel"
      boxShadow="sm"
    >
      <Flex
        wrap="wrap"
        gap={3}
        alignItems="center"
        justifyContent="space-between"
        w="100%"
      >
        {/* Search & Tag Filter */}
        <HStack wrap="wrap" gap={2.5} flex="1" minW={{ base: "100%", md: "320px" }}>
          <HStack flex="1" minW={0} maxW={{ base: "100%", sm: "380px" }} gap={1.5}>
            <Input
              placeholder="Search title, content, or tags..."
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onSearchSubmit();
              }}
              borderRadius="lg"
              borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
            />
            <IconButton
              aria-label="Search diary"
              variant="outline"
              borderRadius="lg"
              borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
              onClick={onSearchSubmit}
            >
              <IoSearch />
            </IconButton>
          </HStack>

          <MenuRoot closeOnSelect={false}>
            <MenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                borderRadius="lg"
                borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
              >
                <MdFilterList />
                Tags
                {selectedTagIds.length > 0 && (
                  <Badge ml={1} variant="solid" borderRadius="full">
                    {selectedTagIds.length}
                  </Badge>
                )}
              </Button>
            </MenuTrigger>
            <MenuContent maxH="280px" overflowY="auto">
              <MenuItem value="manage-tags" onClick={() => navigate("/tags")}>
                <MdSettings />
                Manage Tags
              </MenuItem>
              {selectedTagIds.length > 0 && (
                <MenuItem value="clear-tags" onClick={onClearTagFilters}>
                  Clear tag filter
                </MenuItem>
              )}
              <MenuSeparator />
              {tags.length === 0 ? (
                <MenuItem value="no-tags" disabled>
                  No tags yet
                </MenuItem>
              ) : (
                tags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <MenuItem
                      key={tag.id}
                      value={tag.id}
                      onClick={() => onToggleTagFilter(tag.id)}
                    >
                      <HStack justifyContent="space-between" w="100%">
                        <HStack gap={2}>
                          <Box
                            w={3}
                            h={3}
                            borderRadius="full"
                            style={{ backgroundColor: tag.color }}
                          />
                          <Text fontSize="sm">{tag.name}</Text>
                        </HStack>
                        {active && <Badge size="xs" variant="solid">✓</Badge>}
                      </HStack>
                    </MenuItem>
                  );
                })
              )}
            </MenuContent>
          </MenuRoot>
        </HStack>

        {/* Sort & View Switcher */}
        <HStack gap={2.5} wrap="wrap">
          <Button
            size="sm"
            variant="outline"
            borderRadius="lg"
            borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
            onClick={() =>
              onSortOrderChange(sortOrder === "-entryDate" ? "entryDate" : "-entryDate")
            }
          >
            <MdSort />
            Sort: {sortOrder === "-entryDate" ? "Newest" : "Oldest"}
          </Button>

          <HStack
            gap={1}
            borderWidth="1px"
            borderColor={{ base: "gray.200", _dark: "whiteAlpha.200" }}
            bg={{ base: "gray.100", _dark: "whiteAlpha.100" }}
            borderRadius="xl"
            p={1}
          >
            <Button
              size="xs"
              borderRadius="lg"
              variant={viewMode === "list" ? "solid" : "ghost"}
              onClick={() => onViewModeChange("list")}
            >
              <MdViewAgenda />
              List
            </Button>
            <Button
              size="xs"
              borderRadius="lg"
              variant={viewMode === "calendar" ? "solid" : "ghost"}
              onClick={() => onViewModeChange("calendar")}
            >
              <MdCalendarMonth />
              Calendar
            </Button>
          </HStack>
        </HStack>
      </Flex>

      {/* Date Range & Presets (List view only) */}
      {viewMode === "list" && (
        <Flex
          wrap="wrap"
          gap={3}
          alignItems="center"
          justifyContent="space-between"
          pt={2}
          borderTopWidth="1px"
          borderColor={{ base: "gray.100", _dark: "whiteAlpha.100" }}
        >
          <Flex wrap="wrap" gap={2.5} alignItems="center">
            <HStack gap={1.5}>
              <chakra.label
                htmlFor="diary-date-from"
                fontSize="xs"
                fontWeight="medium"
                color="fg.muted"
              >
                From
              </chakra.label>
              <Input
                id="diary-date-from"
                size="sm"
                type="date"
                w="auto"
                borderRadius="lg"
                borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
                value={dateFrom}
                onChange={(e) => onDateRangeChange(e.target.value, dateTo)}
              />
            </HStack>
            <HStack gap={1.5}>
              <chakra.label
                htmlFor="diary-date-to"
                fontSize="xs"
                fontWeight="medium"
                color="fg.muted"
              >
                To
              </chakra.label>
              <Input
                id="diary-date-to"
                size="sm"
                type="date"
                w="auto"
                borderRadius="lg"
                borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
                value={dateTo}
                onChange={(e) => onDateRangeChange(dateFrom, e.target.value)}
              />
            </HStack>

            <HStack gap={1.5}>
              <Button
                size="xs"
                variant={activePreset === "today" ? "solid" : "subtle"}
                borderRadius="full"
                onClick={() => applyPreset("today")}
              >
                Today
              </Button>
              <Button
                size="xs"
                variant={activePreset === "week" ? "solid" : "subtle"}
                borderRadius="full"
                onClick={() => applyPreset("week")}
              >
                This Week
              </Button>
              <Button
                size="xs"
                variant={activePreset === "month" ? "solid" : "subtle"}
                borderRadius="full"
                onClick={() => applyPreset("month")}
              >
                This Month
              </Button>
            </HStack>
          </Flex>

          {hasActiveFilters && (
            <Button
              size="xs"
              variant="ghost"
              colorPalette="red"
              borderRadius="full"
              onClick={onClearAllFilters}
            >
              <MdClear />
              Clear All Filters
            </Button>
          )}
        </Flex>
      )}

      {viewMode === "calendar" && hasActiveFilters && (
        <Flex justifyContent="flex-end">
          <Button
            size="xs"
            variant="ghost"
            colorPalette="red"
            borderRadius="full"
            onClick={onClearAllFilters}
          >
            <MdClear />
            Clear All Filters
          </Button>
        </Flex>
      )}

      {/* Active Tag Filter Chips */}
      {selectedTagIds.length > 0 && (
        <Flex wrap="wrap" gap={1.5} alignItems="center">
          <Text fontSize="xs" color="fg.muted" fontWeight="medium">
            Filtered by:
          </Text>
          {selectedTagIds.map((id) => {
            const tag = tags.find((t) => t.id === id);
            if (!tag) return null;
            return (
              <Badge
                key={tag.id}
                asChild
                size="sm"
                borderRadius="full"
                px={2.5}
                py={0.5}
                cursor="pointer"
                style={{
                  backgroundColor: tag.color,
                  color: "#ffffff",
                }}
              >
                <button type="button" onClick={() => onToggleTagFilter(tag.id)}>
                  {tag.name} ×
                </button>
              </Badge>
            );
          })}
        </Flex>
      )}
    </VStack>
  );
};

export default DiaryFiltersToolbar;
