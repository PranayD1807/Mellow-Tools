import { Box, Grid, HStack, Text } from "@chakra-ui/react";
import { Button } from "@/components/ui/button";
import { DiaryEntry } from "@/models/DiaryEntry";
import { Tag } from "@/models/Tag";
import DiaryEntryCard from "./DiaryEntryCard";
import { DiaryEntryFormValues } from "./DiaryEntryDialog";

interface DiaryEntriesGridProps {
  entries: DiaryEntry[];
  tags?: Tag[];
  selectedTagIds?: string[];
  onTagClick?: (tagId: string) => void;
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
  onUpdate: (id: string, values: DiaryEntryFormValues) => Promise<boolean | void>;
  onDelete: (id: string) => Promise<boolean | void>;
  currentPage: number;
  hasMore: boolean;
  hasPrev: boolean;
  nextPage: () => void;
  prevPage: () => void;
  loading?: boolean;
}

const DiaryEntriesGrid: React.FC<DiaryEntriesGridProps> = ({
  entries,
  tags = [],
  selectedTagIds = [],
  onTagClick,
  onCreateTag,
  onUpdate,
  onDelete,
  currentPage,
  hasMore,
  hasPrev,
  nextPage,
  prevPage,
  loading = false,
}) => {
  return (
    <Box w="100%">
      <Grid
        templateColumns={{
          base: "1fr",
          md: "repeat(2, 1fr)",
          lg: "repeat(3, 1fr)",
        }}
        gap={6}
        w="100%"
      >
        {entries.map((entry) => (
          <DiaryEntryCard
            key={entry.id}
            entry={entry}
            tags={tags}
            selectedTagIds={selectedTagIds}
            onTagClick={onTagClick}
            onCreateTag={onCreateTag}
            onUpdate={onUpdate}
            onDelete={onDelete}
          />
        ))}
      </Grid>

      {(hasPrev || hasMore) && (
        <HStack justifyContent="center" gap={4} py={6}>
          <Button size="sm" variant="outline" onClick={prevPage} disabled={!hasPrev}>
            Previous
          </Button>
          <Text fontSize="sm" fontWeight="medium">
            Page {currentPage}
          </Text>
          <Button size="sm" variant="outline" onClick={nextPage} disabled={!hasMore} loading={loading}>
            Next
          </Button>
        </HStack>
      )}
    </Box>
  );
};

export default DiaryEntriesGrid;
