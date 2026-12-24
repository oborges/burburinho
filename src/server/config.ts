// Every setting the server reads from its environment, in one place. Documented in .env.example and INSTALL.md.
// An empty value counts as not set: that is what Compose passes for a variable nobody filled in.
import { accessSync, constants, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const read = (name: string) => process.env[name] || undefined;

/** A setting that cannot be used stops the start. Carrying on would mean saving somewhere nobody chose. */
export function fail(reason: string): never {
  console.error(`Burburinho cannot start: ${reason}`);
  process.exit(1);
}
export const reasonOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

function port() {
  const n = Number(read("PORT") ?? 3000);
  return Number.isInteger(n) && n >= 0 && n <= 65535 ? n : fail(`PORT is "${read("PORT")}", which is not a port number.`);
}
function proxies() {
  const n = Number(read("TRUSTED_PROXIES") ?? 0);
  return Number.isInteger(n) && n >= 0 && n <= 10 ? n : fail(`TRUSTED_PROXIES is "${read("TRUSTED_PROXIES")}". It is the number of proxies in front of the server, such as 1.`);
}
/** Other providers are planned (design/PORTABILITY.md). Until then, asking for one must not quietly save to a local file. */
for (const [name, only] of [["DATABASE_PROVIDER", "sqlite"], ["STORAGE_PROVIDER", "local"]] as const)
  if ((read(name) ?? only) !== only) fail(`${name} is "${read(name)}". This version supports only "${only}".`);

/**
 * A folder that will hold data. A path somebody chose must already be there: if its disk is not mounted, creating the
 * folder would put the data on storage that disappears with the container. Only the default folder is created.
 */
function folder(path: string, setting: string | null) {
  const at = resolve(path), from = setting ? ` (from ${setting})` : "";
  if (!existsSync(at)) {
    if (setting) fail(`the folder ${at}${from} does not exist. Mount the disk or create the folder, then start again.`);
    try { mkdirSync(at, { recursive: true }); } catch (e) { fail(`the folder ${at} could not be created. ${reasonOf(e)}`); }
  }
  if (!statSync(at).isDirectory()) fail(`${at}${from} is not a folder.`);
  try { accessSync(at, constants.R_OK | constants.W_OK | constants.X_OK); } catch { fail(`the folder ${at}${from} cannot be written by this user${process.getuid ? ` (id ${process.getuid()})` : ""}. Change its owner or the user, then start again.`); }
  return at;
}

const chosenDb = read("BURBURINHO_DB"), dbFile = chosenDb ?? "data/burburinho.db", inMemory = dbFile === ":memory:";
const chosenFiles = read("STORAGE_PATH");
if (!inMemory) {
  folder(dirname(dbFile), chosenDb ? "BURBURINHO_DB" : null);
  if (existsSync(dbFile)) try { accessSync(dbFile, constants.R_OK | constants.W_OK); } catch { fail(`the database ${resolve(dbFile)} cannot be written by this user. Change its owner or the user, then start again.`); }
}

export const config = {
  port: port(),
  host: read("HOST") ?? "0.0.0.0",
  production: read("NODE_ENV") === "production",
  /** SQLite file, or ":memory:" for a server that keeps nothing. */
  dbFile,
  inMemory,
  /** Uploaded images. Beside the database unless STORAGE_PATH says otherwise, as in every version before. */
  uploads: folder(chosenFiles ?? join(inMemory ? "data" : dirname(dbFile), "uploads"), chosenFiles ? "STORAGE_PATH" : null),
  adminPassword: read("BURBURINHO_ADMIN_PASSWORD") ?? "",
  secret: read("BURBURINHO_SECRET") ?? "",
  publicUrl: read("PUBLIC_URL") ?? null,
  /** How many proxies in front of the server add the address they saw to X-Forwarded-For. 0: the header is not believed. */
  trustedProxies: proxies(),
  /** Inside a container the machine's own address is one that no phone can reach. */
  inContainer: existsSync("/.dockerenv") || existsSync("/run/.containerenv"),
};
