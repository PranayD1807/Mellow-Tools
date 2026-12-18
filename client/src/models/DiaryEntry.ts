import { EncryptableEntity } from "./EncryptableEntity";

export class DiaryEntry extends EncryptableEntity {
  id!: string;
  title!: string;
  content!: string;
  tags?: string[];
  entryDate!: string;
  isFavorite?: boolean;
  mood?: string;
  user!: string;
  createdAt!: string;
  updatedAt!: string;

  static encryptFields(): string[] {
    return ["title", "content"];
  }

  encryptFields(): (keyof this)[] {
    return DiaryEntry.encryptFields() as (keyof this)[];
  }
}

export class CreateDiaryEntryData extends EncryptableEntity {
  title?: string;
  content!: string;
  tags?: string[];
  entryDate!: string;
  isFavorite?: boolean;
  mood?: string;

  encryptFields(): (keyof this)[] {
    return ["title", "content"];
  }
}

export interface DiaryCalendarDay {
  date: string; // YYYY-MM-DD
  count: number;
  tagIds: string[];
}
