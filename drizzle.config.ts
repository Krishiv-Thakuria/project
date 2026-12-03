import { defineConfig } from "drizzle-kit";
import { EMBEDDED_DATABASE_URL } from "./src/lib/env";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? EMBEDDED_DATABASE_URL,
  },
  strict: true,
});
