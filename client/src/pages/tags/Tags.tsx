import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Box,
  Flex,
  Grid,
  Heading,
  HStack,
  IconButton,
  Input,
  Text,
  VStack,
} from "@chakra-ui/react";
import TagColorPicker from "@/components/TagColorPicker";
import { MdAdd, MdCheck, MdClose, MdDelete, MdEdit, MdLabel } from "react-icons/md";
import { IoSearch } from "react-icons/io5";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import tagsApi from "@/api/modules/tags.api";
import { fetchAllTags, mergeTags } from "@/helper/tag.helper";
import { Tag } from "@/models/Tag";
import { RootState } from "@/store/store";
import { Button } from "@/components/ui/button";
import SEO from "@/components/SEO";

const Tags = () => {
  const isLoggedIn = useSelector((state: RootState) => state.user.isLoggedIn);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#3182ce");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingEditId, setSavingEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("#3182ce");

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);

  const loadTags = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAllTags(controller.signal);
      if (controller.signal.aborted) return;

      if (res.status === "error") {
        setLoadError(res.err?.message || "Failed to load tags.");
        return;
      }

      if (res.data) {
        const filteredIncoming = res.data.filter(
          (t) => !deletedIdsRef.current.has(t.id)
        );
        setTags((prev) => mergeTags(prev, filteredIncoming));
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      abortControllerRef.current?.abort();
      setTags([]);
      setLoadError(null);
      deletedIdsRef.current.clear();
      return;
    }

    loadTags();
    return () => abortControllerRef.current?.abort();
  }, [isLoggedIn, loadTags]);

  const filteredTags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter((t) => t.name.toLowerCase().includes(q));
  }, [tags, searchQuery]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      const res = await tagsApi.create({ name: trimmed, color: newColor });
      if (res.status === "error") {
        toast.error(res.err?.message || "Failed to create tag");
      } else if (res.data) {
        setTags((prev) =>
          [...prev, res.data!].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
          )
        );
        setNewName("");
        setNewColor("#3182ce");
        setShowCreate(false);
        toast.success("Tag created!");
      }
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (tag: Tag) => {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color || "#3182ce");
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    setSavingEditId(id);
    try {
      const res = await tagsApi.update(id, { name: trimmed, color: editColor });
      if (res.status === "error") {
        toast.error(res.err?.message || "Failed to update tag");
      } else if (res.data) {
        setTags((prev) =>
          prev
            .map((t) => (t.id === id ? res.data! : t))
            .sort((a, b) =>
              a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
            )
        );
        setEditingId((curr) => (curr === id ? null : curr));
        toast.success("Tag updated!");
      }
    } finally {
      setSavingEditId((curr) => (curr === id ? null : curr));
    }
  };

  const handleConfirmDelete = async (id: string) => {
    const res = await tagsApi.delete(id);
    if (res.status === "error") {
      toast.error(res.err?.message || "Failed to delete tag");
      return;
    }
    deletedIdsRef.current.add(id);
    setTags((prev) => prev.filter((t) => t.id !== id));
    setConfirmDeleteId(null);
    toast.success("Tag deleted!");
  };

  return (
    <>
      <SEO
        title="Tags"
        description="Manage universal tags used across your bookmarks, notes, and text templates."
        keywords="tags, organize, bookmarks, notes, templates"
      />
      <Flex direction="column" align="center" p={6} mt={4} w="100%">
        <VStack gap={5} align="stretch" w={{ base: "95%", md: "85%", lg: "960px" }}>
          {/* Header */}
          <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
            <VStack align="start" gap={0.5}>
              <HStack gap={2}>
                <MdLabel size={22} />
                <Heading size="lg">Tags</Heading>
                {tags.length > 0 && (
                  <Badge variant="subtle" borderRadius="full" px={2}>
                    {tags.length}
                  </Badge>
                )}
              </HStack>
              <Text fontSize="xs" color="fg.muted">
                Shared across Bookmarks, Notes, and Text Templates.
              </Text>
            </VStack>

            {isLoggedIn && (
              <Button
                size="sm"
                colorScheme="teal"
                onClick={() => setShowCreate((prev) => !prev)}
              >
                {showCreate ? <MdClose /> : <MdAdd />} {showCreate ? "Close" : "New Tag"}
              </Button>
            )}
          </Flex>

          {isLoggedIn && (
            <>
              {/* Collapsible Create Tag Bar */}
              {showCreate && (
                <form onSubmit={handleCreate}>
                  <Flex
                    direction={{ base: "column", sm: "row" }}
                    gap={3}
                    p={3}
                    borderWidth="1px"
                    borderRadius="md"
                    align={{ base: "stretch", sm: "center" }}
                  >
                    <Input
                      size="sm"
                      placeholder="New tag name..."
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      flex={1}
                    />
                    <TagColorPicker value={newColor} onChange={setNewColor} size="md" />
                    <Button
                      type="submit"
                      size="sm"
                      colorPalette="blue"
                      loading={creating}
                      disabled={!newName.trim()}
                    >
                      Create
                    </Button>
                  </Flex>
                </form>
              )}

              {/* Search Bar */}
              <HStack gap={2}>
                <Flex align="center" position="relative" flex={1}>
                  <Box position="absolute" left={3} color="fg.muted" pointerEvents="none">
                    <IoSearch />
                  </Box>
                  <Input
                    pl={9}
                    size="sm"
                    placeholder="Search tags..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </Flex>
                {searchQuery && (
                  <Button size="sm" variant="ghost" onClick={() => setSearchQuery("")}>
                    Clear
                  </Button>
                )}
              </HStack>

              {/* Tag Grid */}
              {loading && tags.length === 0 ? (
                <Text fontSize="sm" color="fg.muted" textAlign="center" py={8}>
                  Loading tags...
                </Text>
              ) : loadError && tags.length === 0 ? (
                <VStack gap={3} py={8}>
                  <Text fontSize="sm" color="red.500" textAlign="center">
                    {loadError}
                  </Text>
                  <Button size="sm" variant="outline" onClick={loadTags}>
                    Retry
                  </Button>
                </VStack>
              ) : filteredTags.length === 0 ? (
                <Text fontSize="sm" color="fg.muted" textAlign="center" py={8}>
                  {searchQuery
                    ? `No tags matching "${searchQuery}".`
                    : "No tags yet. Click \"New Tag\" to create one."}
                </Text>
              ) : (
                <Grid
                  templateColumns={{
                    base: "repeat(1, 1fr)",
                    sm: "repeat(2, 1fr)",
                    md: "repeat(3, 1fr)",
                    lg: "repeat(4, 1fr)",
                  }}
                  gap={3}
                >
                  {filteredTags.map((tag) => (
                    <Box
                      key={tag.id}
                      p={3}
                      borderWidth="1px"
                      borderRadius="md"
                      borderLeftWidth="4px"
                      style={{ borderLeftColor: tag.color || "#3182ce" }}
                      _hover={{ shadow: "sm" }}
                      transition="box-shadow 0.15s ease"
                    >
                      {editingId === tag.id ? (
                        <VStack gap={2} align="stretch">
                          <HStack gap={1}>
                            <Input
                              size="xs"
                              aria-label="Tag name"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                            />
                            <IconButton
                              size="xs"
                              aria-label="Save tag"
                              colorPalette="green"
                              loading={savingEditId === tag.id}
                              onClick={() => handleSaveEdit(tag.id)}
                            >
                              <MdCheck />
                            </IconButton>
                            <IconButton
                              size="xs"
                              aria-label="Cancel edit"
                              variant="ghost"
                              onClick={() => setEditingId(null)}
                            >
                              <MdClose />
                            </IconButton>
                          </HStack>
                          <TagColorPicker value={editColor} onChange={setEditColor} size="sm" />
                        </VStack>
                      ) : confirmDeleteId === tag.id ? (
                        <Flex align="center" justify="space-between" gap={2}>
                          <Text fontSize="xs" color="red.500" truncate>
                            Delete "{tag.name}"?
                          </Text>
                          <HStack gap={1} flexShrink={0}>
                            <Button
                              size="xs"
                              colorPalette="red"
                              onClick={() => handleConfirmDelete(tag.id)}
                            >
                              Yes
                            </Button>
                            <Button
                              size="xs"
                              variant="ghost"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              No
                            </Button>
                          </HStack>
                        </Flex>
                      ) : (
                        <Flex align="center" justify="space-between" gap={2}>
                          <HStack gap={2} minW={0} flex={1}>
                            <Box
                              w="10px"
                              h="10px"
                              borderRadius="full"
                              bg={tag.color || "#3182ce"}
                              flexShrink={0}
                            />
                            <Text fontSize="sm" fontWeight="medium" truncate>
                              {tag.name}
                            </Text>
                          </HStack>
                          <HStack gap={0.5} flexShrink={0}>
                            <IconButton
                              size="xs"
                              variant="ghost"
                              aria-label={`Edit ${tag.name}`}
                              onClick={() => startEdit(tag)}
                            >
                              <MdEdit />
                            </IconButton>
                            <IconButton
                              size="xs"
                              variant="ghost"
                              colorPalette="red"
                              aria-label={`Delete ${tag.name}`}
                              onClick={() => setConfirmDeleteId(tag.id)}
                            >
                              <MdDelete />
                            </IconButton>
                          </HStack>
                        </Flex>
                      )}
                    </Box>
                  ))}
                </Grid>
              )}
            </>
          )}
        </VStack>
      </Flex>
    </>
  );
};

export default Tags;
