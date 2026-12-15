import {
  sqliteTable,
  text,
  integer,
  check,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
export const products = sqliteTable(
  "products",
  {
    id: text().primaryKey(),
    data: text().notNull(),
    version: integer().notNull(),
    created: integer().notNull(),
  },
  (t) => [check("product_current", sql`${t.version} > 0`)],
);
export const orders = sqliteTable(
  "orders",
  {
    id: text().primaryKey(),
    owner: text().notNull(),
    nonce: text().notNull(),
    created: integer().notNull(),
    data: text().notNull(),
    total: integer().notNull(),
    status: text().notNull(),
    payment: text().notNull(),
    version: integer().notNull(),
  },
  (t) => [
    uniqueIndex("once_per_customer").on(t.owner, t.nonce),
    check("order_current", sql`${t.version} > 0`),
  ],
);
export const config = sqliteTable("config", {
  name: text().primaryKey(),
  data: text().notNull(),
});
export const limits = sqliteTable("limits", {
  subject: text().primaryKey(),
  window: integer().notNull(),
  hits: integer().notNull(),
});

export const events = sqliteTable(
  "events",
  {
    id: text().primaryKey(),
    target: text().notNull(),
    actor: text().notNull(),
    kind: text().notNull(),
    created: integer().notNull(),
    detail: text().notNull(),
    transaction_ref: text(),
  },
  (t) => [uniqueIndex("unique_bank_reference").on(t.transaction_ref)],
);
