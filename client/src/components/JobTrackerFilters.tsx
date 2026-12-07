import {
    Box,
    Flex,
    HStack,
    IconButton,
    Input,
    Text,
} from "@chakra-ui/react";
import { IoSearch } from "react-icons/io5";
import { HiViewGridAdd } from "react-icons/hi";
import { Button } from "@/components/ui/button";
import {
    SelectContent,
    SelectItem,
    SelectRoot,
    SelectTrigger,
    SelectValueText,
} from "@/components/ui/select";
import JobApplicationDialog from "./JobApplicationDialog";
import { CreateJobApplicationData } from "@/models/JobApplication";
import { ListCollection } from "@chakra-ui/react";

interface JobTrackerFiltersProps {
    searchInput: string;
    setSearchInput: (value: string) => void;
    handleSearch: () => void;
    handleKeyPress: (e: React.KeyboardEvent<HTMLInputElement>) => void;
    statusFilter: string;
    setStatusFilter: (value: string) => void;
    setPage: (value: number) => void;
    sortOrder: string;
    setSortOrder: (value: string) => void;
    statusOptions: ListCollection<{ label: string; value: string }>;
    sortOptions: ListCollection<{ label: string; value: string }>;
    handleCreateApplication: (values: Partial<CreateJobApplicationData>) => Promise<void>;
    dateRange: { startDate: string; endDate: string };
    setDateRange: (range: { startDate: string; endDate: string }) => void;
}

const toDateInputValue = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const JobTrackerFilters: React.FC<JobTrackerFiltersProps> = ({
    searchInput,
    setSearchInput,
    handleSearch,
    handleKeyPress,
    statusFilter,
    setStatusFilter,
    setPage,
    sortOrder,
    setSortOrder,
    statusOptions,
    sortOptions,
    handleCreateApplication,
    dateRange,
    setDateRange,
}) => {
    const updateDateRange = (range: { startDate: string; endDate: string }) => {
        setDateRange(range);
        setPage(1);
    };

    const updateStartDate = (startDate: string) => {
        const endDate = dateRange.endDate && startDate > dateRange.endDate
            ? startDate
            : dateRange.endDate;
        updateDateRange({ startDate, endDate });
    };

    const updateEndDate = (endDate: string) => {
        const startDate = dateRange.startDate && endDate && endDate < dateRange.startDate
            ? endDate
            : dateRange.startDate;
        updateDateRange({ startDate, endDate });
    };

    const applyPreset = (preset: "7days" | "30days" | "month" | "3months" | "all") => {
        if (preset === "all") {
            updateDateRange({ startDate: "", endDate: "" });
            return;
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const start = new Date(today);
        if (preset === "7days") start.setDate(start.getDate() - 6);
        if (preset === "30days") start.setDate(start.getDate() - 29);
        if (preset === "month") start.setDate(1);
        if (preset === "3months") {
            start.setDate(1);
            start.setMonth(start.getMonth() - 2);
        }

        updateDateRange({
            startDate: toDateInputValue(start),
            endDate: toDateInputValue(today),
        });
    };

    const invalidRange = dateRange.startDate && dateRange.endDate && dateRange.startDate > dateRange.endDate;

    return (
        <Flex
            direction="column"
            width={{ base: "95%", sm: "90%", md: "95%", lg: "90%" }}
            gap={3}
        >
            <Flex
                direction={{ base: "column", lg: "row" }}
                justify="space-between"
                align={{ base: "stretch", lg: "center" }}
                gap={3}
            >
                {/* Left side: Search and filters */}
                <HStack flex="1" gap={2} flexWrap={{ base: "wrap", md: "nowrap" }}>
                    <Input
                        placeholder="Search..."
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        onKeyDown={handleKeyPress}
                        maxW={{ base: "full", md: "300px" }}
                        h="36px"
                    />
                    <IconButton
                        aria-label="Search"
                        onClick={handleSearch}
                        variant="subtle"
                        size="sm"
                        h="36px"
                    >
                        <IoSearch />
                    </IconButton>

                    <SelectRoot
                        collection={statusOptions}
                        value={[statusFilter]}
                        onValueChange={(details) => {
                            setStatusFilter(details.value[0]);
                            setPage(1);
                        }}
                        width="160px"
                    >
                        <SelectTrigger h="36px">
                            <SelectValueText placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                            {statusOptions.items.map((item) => (
                                <SelectItem key={item.value} item={item}>
                                    {item.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </SelectRoot>

                    <SelectRoot
                        collection={sortOptions}
                        value={[sortOrder]}
                        onValueChange={(details) => {
                            setSortOrder(details.value[0]);
                            setPage(1);
                        }}
                        width="180px"
                    >
                        <SelectTrigger h="36px">
                            <SelectValueText placeholder="Sort by" />
                        </SelectTrigger>
                        <SelectContent>
                            {sortOptions.items.map((item) => (
                                <SelectItem key={item.value} item={item}>
                                    {item.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </SelectRoot>
                </HStack>

                {/* Right side: Add button */}
                <Box>
                    <JobApplicationDialog onSave={handleCreateApplication}>
                        <Button colorScheme="teal" h="36px" px={6}>
                            <HiViewGridAdd /> Add Application
                        </Button>
                    </JobApplicationDialog>
                </Box>
            </Flex>
            <Flex
                direction={{ base: "column", md: "row" }}
                align={{ base: "stretch", md: "center" }}
                justify="space-between"
                gap={3}
            >
                <HStack gap={3} flexWrap="wrap">
                    <Box>
                        <Text fontSize="sm"><label htmlFor="job-tracker-start-date">From</label></Text>
                        <Input
                            id="job-tracker-start-date"
                            aria-label="From"
                            type="date"
                            value={dateRange.startDate}
                            max={dateRange.endDate || undefined}
                            onChange={(event) => updateStartDate(event.target.value)}
                            h="36px"
                            w="165px"
                        />
                    </Box>
                    <Box>
                        <Text fontSize="sm"><label htmlFor="job-tracker-end-date">To</label></Text>
                        <Input
                            id="job-tracker-end-date"
                            aria-label="To"
                            type="date"
                            value={dateRange.endDate}
                            min={dateRange.startDate || undefined}
                            onChange={(event) => updateEndDate(event.target.value)}
                            h="36px"
                            w="165px"
                        />
                    </Box>
                </HStack>
                <HStack gap={2} flexWrap="wrap">
                    <Button size="sm" variant="outline" onClick={() => applyPreset("7days")}>Last 7 days</Button>
                    <Button size="sm" variant="outline" onClick={() => applyPreset("30days")}>Last 30 days</Button>
                    <Button size="sm" variant="outline" onClick={() => applyPreset("month")}>This month</Button>
                    <Button size="sm" variant="outline" onClick={() => applyPreset("3months")}>Last 3 months</Button>
                    <Button size="sm" variant="outline" onClick={() => applyPreset("all")}>All time</Button>
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => applyPreset("all")}
                        disabled={!dateRange.startDate && !dateRange.endDate}
                    >
                        Clear
                    </Button>
                </HStack>
            </Flex>
            {invalidRange && (
                <Text role="alert" color="red.500" fontSize="sm">
                    The From date must be on or before the To date.
                </Text>
            )}
        </Flex>
    );
};

export default JobTrackerFilters;
