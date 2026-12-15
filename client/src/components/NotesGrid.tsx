import React from "react";
import { Grid } from "@chakra-ui/react";
import { TextNote } from "@/models/TextNote";
import { Tag } from "@/models/Tag";
import NoteItem from "./NoteItem";

interface NotesGridProps {
  notes: TextNote[];
  tags?: Tag[];
  selectedTagIds?: string[];
  onTagClick?: (tagId: string) => void;
  onCreateTag?: (name: string, color: string) => Promise<Tag | null>;
  handleDeleteNote: (docId: string) => Promise<void>;
  handleUpdateNote: (
    docId: string,
    values: { text: string; title: string; tags?: string[] }
  ) => Promise<boolean | void>;
}

const NotesGrid: React.FC<NotesGridProps> = ({
  notes,
  tags = [],
  selectedTagIds = [],
  onTagClick,
  onCreateTag,
  handleDeleteNote,
  handleUpdateNote,
}) => {
  return (
    <Grid
      w="100%"
      templateColumns={{
        base: "repeat(1, 1fr)",
        md: "repeat(2, 1fr)",
        xl: "repeat(3, 1fr)",
      }}
      gap={5}
      p={4}
    >
      {notes.map((note) => (
        <NoteItem
          key={note.id}
          note={note}
          tags={tags}
          selectedTagIds={selectedTagIds}
          onTagClick={onTagClick}
          onCreateTag={onCreateTag}
          handleDeleteNote={handleDeleteNote}
          handleUpdateNote={handleUpdateNote}
        />
      ))}
    </Grid>
  );
};

export default NotesGrid;
