import { useEffect, useState } from "react";
import { fetchAllTags, mergeTags } from "@/helper/tag.helper";
import { Tag } from "@/models/Tag";

export function useAvailableTags(enabled: boolean) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [tagLoadError, setTagLoadError] = useState<string | null>(null);
  const [tagLoadVersion, setTagLoadVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setTags([]);
      setTagLoadError(null);
      return;
    }

    const controller = new AbortController();
    setTagLoadError(null);

    async function loadTags() {
      try {
        const res = await fetchAllTags(controller.signal);
        if (controller.signal.aborted) return;
        if (res.status === "error" || !res.data) {
          setTagLoadError(res.err?.message || "Please try again.");
          return;
        }
        setTags((prev) => mergeTags(prev, res.data));
        // Only a catalogue load can reveal names for tags on existing search results.
        setTagLoadVersion((version) => version + 1);
      } catch {
        if (!controller.signal.aborted) setTagLoadError("Please try again.");
      }
    }

    void loadTags();
    return () => controller.abort();
  }, [enabled, attempt]);

  return {
    tags,
    setTags,
    tagLoadError,
    tagLoadVersion,
    retryTagLoad: () => setAttempt((value) => value + 1),
  };
}
