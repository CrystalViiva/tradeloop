import { loadEnvConfig } from "@next/env";
import { Client } from "pg";

loadEnvConfig(process.cwd());
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must point to the local development database.");

const source = new URL(databaseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(source.hostname)) {
  throw new Error("Refusing to create a test database on a non-local PostgreSQL server.");
}
const sourceName = decodeURIComponent(source.pathname.slice(1));
const testName = `${sourceName}_test`;
async function main() {
  const client = new Client({ connectionString: databaseUrl });
  try {
    await client.connect();
    const existing = await client.query("select 1 from pg_database where datname = $1", [testName]);
    if (existing.rowCount) {
      console.log(`Database ${testName} already exists; left unchanged.`);
    } else {
      await client.query(`CREATE DATABASE "${testName.replaceAll('"', '""')}"`);
      console.log(`Created isolated database ${testName}.`);
    }
  } finally {
    await client.end();
  }
}

void main();
