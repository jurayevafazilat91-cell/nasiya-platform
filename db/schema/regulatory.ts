import { sql } from "drizzle-orm";
import { bigint, check, date, pgTable, primaryKey, text } from "drizzle-orm/pg-core";

// Values the law sets for every store, so there is no tenant_id: the app role can only read them, and a new
// decree is a new row in a migration. A value holds from its date until the next row's.
export const regulatoryParameters = pgTable(
  "regulatory_parameters",
  {
    key: text("key").notNull(),
    effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
    value: bigint("value", { mode: "bigint" }).notNull(),
    document: text("document").notNull(),
    sourceUrl: text("source_url").notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.effectiveFrom] }), check("regulatory_parameters_value_check", sql`${t.value} > 0`)],
);
