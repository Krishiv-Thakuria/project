import { afterAll, afterEach } from "vitest";
import { closeDatabase } from "@/db/client";
import { setClock } from "@/lib/clock";

afterEach(() => {
  setClock(null);
});

afterAll(async () => {
  await closeDatabase();
});
