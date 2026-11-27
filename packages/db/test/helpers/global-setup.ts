import { migrateTestDatabase } from "../../src/testing/migrate-test-database.js";

export default function setup(): void {
  migrateTestDatabase();
}
