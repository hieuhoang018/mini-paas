import { migrateTestDatabase } from "@minipaas/db/testing";

export default function setup(): void {
  migrateTestDatabase();
}
