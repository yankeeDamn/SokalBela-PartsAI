import { boolean, pgTable, text, uuid } from "drizzle-orm/pg-core";
export const users = pgTable("users", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull(),
  suspended: boolean().notNull(),
});
export const organizations = pgTable("organizations", {
  id: uuid().primaryKey(),
  name: text().notNull(),
  kind: text().notNull(),
  region: text().notNull(),
  verified: boolean().notNull(),
});
