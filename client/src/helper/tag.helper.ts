import tagsApi from "@/api/modules/tags.api";
import { ApiResponse } from "@/models/ApiResponse";
import { Tag } from "@/models/Tag";

export const sortTags = (tags: Tag[]): Tag[] =>
  [...tags].sort((a, b) =>
    (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" })
  );

/**
 * Merge two tag lists, deduplicating by ID (primary wins over fallback) and sorting alphabetically.
 */
export const mergeTags = (primary: Tag[], fallback: Tag[] = []): Tag[] => {
  const byId = new Map<string, Tag>();
  for (const tag of fallback) {
    byId.set(tag.id, tag);
  }
  for (const tag of primary) {
    byId.set(tag.id, tag);
  }
  return sortTags(Array.from(byId.values()));
};

export const matchesTagFilter = (
  itemTags: string[] | undefined,
  selectedTagIds: string[]
): boolean =>
  selectedTagIds.length === 0 ||
  (itemTags || []).some((id) => selectedTagIds.includes(id));

/**
 * Fetch all tag pages sequentially via tagsApi.getAll so pickers, filters, and the Tags page
 * receive the complete tag list even when a user has more than 100 tags.
 */
export const fetchAllTags = async (signal?: AbortSignal): Promise<ApiResponse<Tag[]>> => {
  const firstPage = await tagsApi.getAll({ page: 1, limit: 100 }, signal);
  if (firstPage.status === "error" || !firstPage.data) {
    return firstPage;
  }

  let allTags = firstPage.data;
  const totalPages = firstPage.totalPages || 1;

  for (let page = 2; page <= totalPages; page += 1) {
    if (signal?.aborted) break;
    const nextPage = await tagsApi.getAll({ page, limit: 100 }, signal);
    if (nextPage.status === "error" || !nextPage.data) {
      return nextPage;
    }
    allTags = mergeTags(nextPage.data, allTags);
  }

  return {
    ...firstPage,
    data: allTags,
    results: allTags.length,
  };
};
