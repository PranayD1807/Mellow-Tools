import { EncryptableEntity } from "./EncryptableEntity";

export class Tag extends EncryptableEntity {
  id!: string;
  name!: string;
  color!: string;
  user!: string;
  createdAt!: string;
  updatedAt!: string;

  static encryptFields(): string[] {
    return ["name"];
  }

  encryptFields(): (keyof this)[] {
    return Tag.encryptFields() as (keyof this)[];
  }
}

export class CreateTagData extends EncryptableEntity {
  name!: string;
  color?: string;

  encryptFields(): (keyof this)[] {
    return ["name"];
  }
}
