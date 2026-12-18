import { useEffect, useMemo, useState } from "react";
import {
  Badge,
  Box,
  chakra,
  createListCollection,
  Flex,
  Grid,
  Heading,
  HStack,
  IconButton,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import { FaRegCalendarAlt } from "react-icons/fa";
import { MdChevronLeft, MdChevronRight, MdToday } from "react-icons/md";
import diaryApi, { DiaryQueryParams } from "@/api/modules/diary.api";
import { DiaryCalendarDay, DiaryEntry } from "@/models/DiaryEntry";
import { Tag } from "@/models/Tag";
import { formatDiaryDate, getTodayDateKey, getUtcDateKey } from "@/helper/date.helper";
import { Button } from "@/components/ui/button";
import {
  SelectContent,
  SelectIndicator,
  SelectItem,
  SelectRoot,
  SelectTrigger,
  SelectValueText,
} from "@/components/ui/select";
import DiaryEntryCard from "./DiaryEntryCard";
import { DiaryEntryFormValues } from "./DiaryEntryDialog";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MAX_VISIBLE_DOTS = 4;
const CALENDAR_FETCH_PAGE_SIZE = 100;
const MONTH_COLLECTION = createListCollection({
  items: MONTHS.map((label, idx) => ({
    label,
    value: String(idx + 1),
  })),
});

async function fetchAllEntriesForRange(
  params: Omit<DiaryQueryParams, "page" | "limit">,
  signal?: AbortSignal
): Promise<{ data: DiaryEntry[]; error?: string }> {
  const allEntries: DiaryEntry[] = [];
  let page = 1;
  let totalPages = 1;

  do {
    const res = await diaryApi.getAll(
      { ...params, page, limit: CALENDAR_FETCH_PAGE_SIZE },
      signal
    );
    if (signal?.aborted) {
      return { data: [] };
    }
    if (res.status === "error") {
      return { data: [], error: res.err?.message || "Failed to load entries" };
    }
    const batch = res.data || [];
    allEntries.push(...batch);
    totalPages = res.totalPages || 1;
    if (batch.length < CALENDAR_FETCH_PAGE_SIZE) break;
    page += 1;
  } while (page <= totalPages);

  return { data: allEntries };
}

interface DiaryCalendarViewProps {
  tags: Tag[];
  selectedTagIds: string[];
  searchTerm?: string;
  sortOrder?: "-entryDate" | "entryDate";
  onTagClick: (tagId: string) => void;
  onCreateTag: (name: string, color: string) => Promise<Tag | null>;
  onUpdateEntry: (id: string, values: DiaryEntryFormValues) => Promise<boolean>;
  onDeleteEntry: (id: string) => Promise<boolean | void>;
  onSelectedDateChange?: (dateKey: string | null) => void;
  refreshKey: number;
}

const DiaryCalendarView: React.FC<DiaryCalendarViewProps> = ({
  tags,
  selectedTagIds,
  searchTerm = "",
  sortOrder = "-entryDate",
  onTagClick,
  onCreateTag,
  onUpdateEntry,
  onDeleteEntry,
  onSelectedDateChange,
  refreshKey,
}) => {
  const todayKey = getTodayDateKey();
  const [todayYear, todayMonth] = todayKey.split("-").map(Number);

  const [year, setYear] = useState(todayYear);
  const [month, setMonth] = useState(todayMonth);
  const [selectedDate, setSelectedDateState] = useState<string | null>(null);
  const setSelectedDate = (dateKey: string | null) => {
    setSelectedDateState(dateKey);
    onSelectedDateChange?.(dateKey);
  };
  const [panelScope, setPanelScope] = useState<"day" | "month">("month");
  const [calendarDays, setCalendarDays] = useState<DiaryCalendarDay[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [panelEntries, setPanelEntries] = useState<DiaryEntry[]>([]);
  const [panelLoading, setPanelLoading] = useState(false);
  const [localRefresh, setLocalRefresh] = useState(0);

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const calendarMap = useMemo(
    () => new Map(calendarDays.map((d) => [d.date, d])),
    [calendarDays]
  );

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  useEffect(() => {
    const controller = new AbortController();
    const loadCalendar = async () => {
      setCalendarLoading(true);
      setCalendarError(null);
      setCalendarDays([]);

      const q = searchTerm.trim().toLowerCase();
      if (q) {
        const mm = String(month).padStart(2, "0");
        const lastDay = String(daysInMonth).padStart(2, "0");
        const { data, error } = await fetchAllEntriesForRange(
          {
            sort: "-entryDate",
            tags: selectedTagIds,
            dateFrom: `${year}-${mm}-01`,
            dateTo: `${year}-${mm}-${lastDay}`,
          },
          controller.signal
        );
        if (!controller.signal.aborted) {
          if (error) {
            setCalendarError(error);
            setCalendarDays([]);
          } else {
            const grouped = new Map<string, { count: number; tagSet: Set<string> }>();
            for (const entry of data) {
              const matchesTag = (entry.tags || []).some((id) =>
                tagMap.get(id)?.name?.toLowerCase().includes(q)
              );
              const matchesText =
                (entry.title && entry.title.toLowerCase().includes(q)) ||
                (entry.content && entry.content.toLowerCase().includes(q)) ||
                matchesTag;
              if (!matchesText) continue;
              const dateKey = getUtcDateKey(entry.entryDate);
              if (!dateKey) continue;
              const bucket = grouped.get(dateKey) || { count: 0, tagSet: new Set<string>() };
              bucket.count += 1;
              (entry.tags || []).forEach((id) => bucket.tagSet.add(id));
              grouped.set(dateKey, bucket);
            }
            setCalendarDays(
              Array.from(grouped.entries()).map(([date, info]) => ({
                date,
                count: info.count,
                tagIds: Array.from(info.tagSet),
              }))
            );
          }
          setCalendarLoading(false);
        }
        return;
      }

      const res = await diaryApi.getCalendar(
        { year, month, tags: selectedTagIds },
        controller.signal
      );
      if (!controller.signal.aborted) {
        if (res.status === "error") {
          setCalendarError(res.err?.message || "Failed to load calendar");
          setCalendarDays([]);
        } else {
          setCalendarDays(res.data || []);
        }
        setCalendarLoading(false);
      }
    };
    loadCalendar();
    return () => controller.abort();
  }, [year, month, daysInMonth, selectedTagIds, searchTerm, tagMap, refreshKey, localRefresh]);

  useEffect(() => {
    const controller = new AbortController();
    const loadPanelEntries = async () => {
      if (panelScope === "day" && !selectedDate) {
        setPanelEntries([]);
        return;
      }
      setPanelLoading(true);
      const mm = String(month).padStart(2, "0");
      const lastDay = String(daysInMonth).padStart(2, "0");
      const dateFrom =
        panelScope === "month" || !selectedDate ? `${year}-${mm}-01` : selectedDate;
      const dateTo =
        panelScope === "month" || !selectedDate ? `${year}-${mm}-${lastDay}` : selectedDate;

      const { data, error } = await fetchAllEntriesForRange(
        {
          sort: sortOrder,
          tags: selectedTagIds,
          dateFrom,
          dateTo,
        },
        controller.signal
      );
      if (!controller.signal.aborted) {
        setPanelEntries(error ? [] : data);
        setPanelLoading(false);
      }
    };
    loadPanelEntries();
    return () => controller.abort();
  }, [
    panelScope,
    selectedDate,
    year,
    month,
    daysInMonth,
    selectedTagIds,
    sortOrder,
    refreshKey,
    localRefresh,
  ]);

  const filteredPanelEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return panelEntries;
    return panelEntries.filter((entry) => {
      const matchesTag = (entry.tags || []).some((id) =>
        tagMap.get(id)?.name?.toLowerCase().includes(q)
      );
      return (
        (entry.title && entry.title.toLowerCase().includes(q)) ||
        (entry.content && entry.content.toLowerCase().includes(q)) ||
        matchesTag
      );
    });
  }, [panelEntries, searchTerm, tagMap]);

  const handlePrevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
    setSelectedDate(null);
    setPanelScope("month");
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedDate(null);
    setPanelScope("month");
  };

  const yearOptions = useMemo(() => {
    const start = Math.min(year, todayYear - 10);
    const end = Math.max(year, todayYear + 2);
    const list: number[] = [];
    for (let y = end; y >= start; y -= 1) {
      list.push(y);
    }
    return list;
  }, [year, todayYear]);

  const yearCollection = useMemo(
    () =>
      createListCollection({
        items: yearOptions.map((y) => ({
          label: String(y),
          value: String(y),
        })),
      }),
    [yearOptions]
  );

  const handleJumpToday = () => {
    setYear(todayYear);
    setMonth(todayMonth);
    setSelectedDate(todayKey);
    setPanelScope("day");
  };

  const monthLabel = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(
    "en-US",
    {
      timeZone: "UTC",
      month: "long",
      year: "numeric",
    }
  );

  const totalMonthEntries = useMemo(
    () => calendarDays.reduce((sum, day) => sum + day.count, 0),
    [calendarDays]
  );

  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();

  const cells: Array<{ day: number | null; dateKey: string | null }> = [];
  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push({ day: null, dateKey: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const mm = String(month).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    cells.push({ day, dateKey: `${year}-${mm}-${dd}` });
  }

  return (
    <Grid
      templateColumns={{ base: "1fr", lg: "7fr 5fr" }}
      gap={6}
      alignItems="stretch"
      w="100%"
    >
      {/* Left: Month Calendar Card */}
      <Box
        borderWidth="1px"
        borderColor={{ base: "gray.200", _dark: "whiteAlpha.200" }}
        borderRadius="2xl"
        p={{ base: 4, md: 5 }}
        bg="bg.panel"
        boxShadow="sm"
      >
        {/* Month Header */}
        <Flex
          justifyContent="space-between"
          alignItems="center"
          wrap="wrap"
          gap={3}
          mb={5}
        >
          <HStack gap={{ base: 1.5, sm: 2 }} flexShrink={0}>
            <IconButton
              aria-label="Previous month"
              variant="outline"
              size="sm"
              borderRadius="lg"
              borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
              onClick={handlePrevMonth}
            >
              <MdChevronLeft />
            </IconButton>
            <VStack alignItems="start" gap={0} minW={{ base: "120px", sm: "160px" }} px={1}>
              <Heading size={{ base: "sm", sm: "md" }} fontWeight="bold">
                {monthLabel}
              </Heading>
              <Text fontSize="xs" color="fg.muted">
                {totalMonthEntries} {totalMonthEntries === 1 ? "entry" : "entries"} this month
              </Text>
            </VStack>
            <IconButton
              aria-label="Next month"
              variant="outline"
              size="sm"
              borderRadius="lg"
              borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
              onClick={handleNextMonth}
            >
              <MdChevronRight />
            </IconButton>
          </HStack>

          <HStack gap={2} wrap="wrap">
            {calendarLoading && <Spinner size="sm" />}
            <SelectRoot
              size="sm"
              width="82px"
              collection={MONTH_COLLECTION}
              value={[String(month)]}
              onValueChange={(details) => {
                const next = Number(details.value[0]);
                if (!Number.isNaN(next)) {
                  setMonth(next);
                  setSelectedDate(null);
                  setPanelScope("month");
                }
              }}
            >
              <SelectTrigger
                aria-label="Select month"
                h={8}
                borderRadius="lg"
                borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
                bg={{ base: "bg.subtle", _dark: "bg.panel" }}
                cursor="pointer"
              >
                <SelectValueText />
                <SelectIndicator />
              </SelectTrigger>
              <SelectContent maxH="240px" overflowY="auto">
                {MONTH_COLLECTION.items.map((item) => (
                  <SelectItem key={item.value} item={item}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </SelectRoot>
            <SelectRoot
              size="sm"
              width="92px"
              collection={yearCollection}
              value={[String(year)]}
              onValueChange={(details) => {
                const next = Number(details.value[0]);
                if (!Number.isNaN(next)) {
                  setYear(next);
                  setSelectedDate(null);
                  setPanelScope("month");
                }
              }}
            >
              <SelectTrigger
                aria-label="Select year"
                h={8}
                borderRadius="lg"
                borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
                bg={{ base: "bg.subtle", _dark: "bg.panel" }}
                cursor="pointer"
              >
                <SelectValueText />
                <SelectIndicator />
              </SelectTrigger>
              <SelectContent maxH="240px" overflowY="auto">
                {yearCollection.items.map((item) => (
                  <SelectItem key={item.value} item={item}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </SelectRoot>
            <Button
              size="sm"
              variant="outline"
              borderRadius="lg"
              borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
              onClick={handleJumpToday}
            >
              <MdToday />
              Today
            </Button>
          </HStack>
        </Flex>

        {/* Weekday Headers */}
        {calendarError && (
          <Text role="alert" fontSize="xs" color="red.400" mb={2}>
            {calendarError}
          </Text>
        )}
        <Grid templateColumns="repeat(7, 1fr)" gap={{ base: 1, sm: 2 }} mb={2}>
          {WEEKDAYS.map((day) => (
            <Text
              key={day}
              textAlign="center"
              fontSize={{ base: "2xs", sm: "xs" }}
              fontWeight="bold"
              color="fg.muted"
              textTransform="uppercase"
              letterSpacing="wider"
              py={1}
            >
              {day}
            </Text>
          ))}
        </Grid>

        {/* 7-column Calendar Grid */}
        <Grid templateColumns="repeat(7, 1fr)" gap={{ base: 1, sm: 2 }}>
          {cells.map((cell, idx) => {
            if (!cell.day || !cell.dateKey) {
              return <Box key={`empty-${idx}`} minH={{ base: "52px", sm: "68px", md: "80px" }} />;
            }

            const summary = calendarMap.get(cell.dateKey);
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDate;

            const dayTags = (summary?.tagIds || [])
              .map((id) => tagMap.get(id))
              .filter((t): t is Tag => !!t);
            const visibleTags = dayTags.slice(0, MAX_VISIBLE_DOTS);
            const overflowCount = Math.max(0, dayTags.length - MAX_VISIBLE_DOTS);

            const tooltipText = summary
              ? `${summary.count} ${summary.count === 1 ? "entry" : "entries"}${
                  dayTags.length > 0
                    ? ` • ${dayTags.map((t) => t.name).join(", ")}`
                    : ""
                }`
              : undefined;

            return (
              <chakra.button
                key={cell.dateKey}
                type="button"
                onClick={() => {
                  if (selectedDate === cell.dateKey && panelScope === "day") {
                    setSelectedDate(null);
                    setPanelScope("month");
                  } else {
                    setSelectedDate(cell.dateKey!);
                    setPanelScope("day");
                  }
                }}
                title={tooltipText}
                data-testid={`calendar-day-${cell.dateKey}`}
                minH={{ base: "52px", sm: "68px", md: "80px" }}
                p={{ base: 1, sm: 2 }}
                borderRadius={{ base: "lg", sm: "xl" }}
                borderWidth={isSelected ? "2px" : "1px"}
                borderColor={
                  isSelected
                    ? { base: "gray.800", _dark: "whiteAlpha.800" }
                    : { base: "gray.200", _dark: "whiteAlpha.200" }
                }
                bg={
                  isSelected
                    ? { base: "gray.200", _dark: "whiteAlpha.200" }
                    : summary
                    ? { base: "gray.100", _dark: "whiteAlpha.100" }
                    : { base: "gray.50", _dark: "whiteAlpha.50" }
                }
                _hover={{
                  borderColor: { base: "gray.500", _dark: "whiteAlpha.500" },
                  bg: isSelected
                    ? { base: "gray.200", _dark: "whiteAlpha.300" }
                    : { base: "gray.100", _dark: "whiteAlpha.200" },
                }}
                transition="all 0.15s ease"
                display="flex"
                flexDirection="column"
                justifyContent="space-between"
                alignItems="stretch"
                textAlign="left"
                cursor="pointer"
              >
                <HStack justifyContent="space-between" alignItems="center">
                  <Flex
                    w={{ base: 5, sm: 6 }}
                    h={{ base: 5, sm: 6 }}
                    alignItems="center"
                    justifyContent="center"
                    borderRadius="full"
                    color={isToday ? { base: "blue.600", _dark: "blue.300" } : undefined}
                    fontSize="xs"
                    fontWeight={isToday || isSelected ? "bold" : "semibold"}
                  >
                    {cell.day}
                  </Flex>
                  {summary && (
                    <Badge
                      size="xs"
                      variant="subtle"
                      borderRadius="full"
                      display={{ base: "none", sm: "inline-flex" }}
                    >
                      {summary.count}
                    </Badge>
                  )}
                </HStack>

                {summary && (
                  <HStack gap={{ base: 0.5, sm: 1 }} wrap="wrap" mt={1}>
                    {visibleTags.length > 0 ? (
                      visibleTags.map((tag) => (
                        <Box
                          key={tag.id}
                          w={{ base: 1.5, sm: 2.5 }}
                          h={{ base: 1.5, sm: 2.5 }}
                          borderRadius="full"
                          title={tag.name}
                          style={{ backgroundColor: tag.color }}
                        />
                      ))
                    ) : (
                      <Box
                        w={{ base: 1.5, sm: 2.5 }}
                        h={{ base: 1.5, sm: 2.5 }}
                        borderRadius="full"
                        bg="gray.400"
                      />
                    )}
                    {overflowCount > 0 && (
                      <Text fontSize="2xs" color="fg.muted" fontWeight="bold">
                        +{overflowCount}
                      </Text>
                    )}
                  </HStack>
                )}
              </chakra.button>
            );
          })}
        </Grid>
      </Box>

      {/* Right: Selected Day / Whole Month Entries Panel */}
      <VStack
        alignItems="stretch"
        gap={4}
        p={{ base: 4, md: 5 }}
        borderWidth="1px"
        borderColor={{ base: "gray.200", _dark: "whiteAlpha.200" }}
        borderRadius="2xl"
        bg="bg.panel"
        boxShadow="sm"
        h={{ base: "auto", lg: "600px" }}
      >
        <Flex justifyContent="space-between" alignItems="center" wrap="wrap" gap={2} flexShrink={0}>
          <VStack alignItems="start" gap={0}>
            <HStack gap={2}>
              <Text fontSize="xs" color="fg.muted" fontWeight="semibold" textTransform="uppercase">
                {panelScope === "day" ? "Selected Day" : "All Month Entries"}
              </Text>
              <Badge size="xs" variant="subtle" borderRadius="full">
                {filteredPanelEntries.length}
              </Badge>
            </HStack>
            <Heading size="md">
              {panelScope === "day" && selectedDate ? formatDiaryDate(selectedDate) : monthLabel}
            </Heading>
          </VStack>

          <HStack
            gap={1}
            borderWidth="1px"
            borderColor={{ base: "gray.200", _dark: "whiteAlpha.200" }}
            bg={{ base: "gray.100", _dark: "whiteAlpha.100" }}
            borderRadius="lg"
            p={0.5}
          >
            <Button
              size="xs"
              variant={panelScope === "day" ? "solid" : "ghost"}
              disabled={!selectedDate}
              onClick={() => {
                if (selectedDate) setPanelScope("day");
              }}
            >
              Day
            </Button>
            <Button
              size="xs"
              variant={panelScope === "month" ? "solid" : "ghost"}
              onClick={() => {
                setSelectedDate(null);
                setPanelScope("month");
              }}
            >
              Whole Month
            </Button>
          </HStack>
        </Flex>

        {panelLoading ? (
          <Flex justifyContent="center" py={10}>
            <Spinner />
          </Flex>
        ) : filteredPanelEntries.length === 0 ? (
          <VStack
            py={10}
            px={4}
            borderWidth="1px"
            borderStyle="dashed"
            borderColor={{ base: "gray.300", _dark: "whiteAlpha.200" }}
            borderRadius="xl"
            gap={3}
            textAlign="center"
          >
            <Box color="fg.muted" fontSize="2xl">
              <FaRegCalendarAlt />
            </Box>
            <VStack gap={1}>
              <Text fontWeight="semibold" fontSize="sm">
                {panelScope === "day"
                  ? "No diary entries on this date"
                  : "No diary entries match your filters this month"}
              </Text>
              <Text color="fg.muted" fontSize="xs">
                Capture a thought, reflection, or milestone for{" "}
                {formatDiaryDate(selectedDate || todayKey)}.
              </Text>
            </VStack>
          </VStack>
        ) : (
          <Box overflowY="auto" flex="1" minH={0} pr={1}>
            <VStack alignItems="stretch" gap={3}>
              {filteredPanelEntries.map((entry) => (
                <DiaryEntryCard
                  key={entry.id}
                  entry={entry}
                  tags={tags}
                  selectedTagIds={selectedTagIds}
                  onTagClick={onTagClick}
                  onCreateTag={onCreateTag}
                  onUpdate={async (id, values) => {
                    const ok = await onUpdateEntry(id, values);
                    if (ok) setLocalRefresh((r) => r + 1);
                    return ok;
                  }}
                  onDelete={async (id) => {
                    const ok = await onDeleteEntry(id);
                    if (ok !== false) setLocalRefresh((r) => r + 1);
                    return ok;
                  }}
                />
              ))}
            </VStack>
          </Box>
        )}
      </VStack>
    </Grid>
  );
};

export default DiaryCalendarView;
