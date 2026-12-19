// Boost-X make.fun entry validator.
//
// Reads POSTS.json from the bot directory, validates that it lists 1-4
// X post URLs from @Arifegy2 (case-insensitive) whose ids are strictly
// increasing and newer than the pool floor post, with no duplicate ids,
// and copies the file byte-for-byte to the output directory. Prints a
// deterministic summary to stdout. Exits 1 with a message on stderr
// when validation fails; exits 0 on success.
//
// Runs directly with Node 22: `node main.ts`

import { existsSync, mkdirSync, readFileSync, writeFileSync, accessSync, constants } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

interface PostsFile {
  posts: string[];
}

interface ParsedPost {
  url: string;
  handle: string;
  id: string;
}

const MAX_POSTS = 4;
const MIN_POSTS = 1;

// This entry is specifically for Arif's account; a well-formed URL from
// any other handle is still the wrong entry and must be rejected.
const EXPECTED_HANDLE = "Arifegy2";

// Pool floor post for this Boost-X round: every submitted quote must be
// newer than it. Compared as BigInt because X ids exceed
// Number.MAX_SAFE_INTEGER, so Number comparison could equate distinct ids.
const POOL_FLOOR_ID = 2130763312912814529n;

// https://x.com/<handle>/status/<numeric id>
// Handle: letters, digits, underscore (X handles are 1-15 chars).
const POST_URL_PATTERN = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d+)$/;

class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

/**
 * Directory that contains POSTS.json: MAKEFUN_BOT_DIR when set,
 * otherwise the directory this file lives in.
 */
function resolveBotDir(): string {
  const fromEnv = process.env.MAKEFUN_BOT_DIR;
  if (fromEnv && fromEnv.trim() !== "") {
    return resolve(fromEnv);
  }
  try {
    return dirname(fileURLToPath(import.meta.url));
  } catch {
    return process.cwd();
  }
}

/**
 * Directory the validated POSTS.json is copied to: MAKEFUN_OUTPUT_DIR
 * when set, otherwise /output when it exists and is writable,
 * otherwise ./out relative to the current working directory.
 */
function resolveOutputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv && fromEnv.trim() !== "") {
    return resolve(fromEnv);
  }
  if (isWritableDirectory("/output")) {
    return "/output";
  }
  return resolve(process.cwd(), "out");
}

function isWritableDirectory(path: string): boolean {
  try {
    if (!existsSync(path)) return false;
    accessSync(path, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** Read the raw bytes of POSTS.json so the copy stays byte-identical. */
function readPostsFile(botDir: string): Buffer {
  const filePath = join(botDir, "POSTS.json");
  try {
    return readFileSync(filePath);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new ValidationError(`cannot read POSTS.json at ${filePath}: ${reason}`);
  }
}

/** Parse JSON and check the top-level shape: {"posts": [...]}. */
function parsePostsFile(raw: Buffer): PostsFile {
  if (raw.length === 0 || raw.toString("utf8").trim() === "") {
    throw new ValidationError("POSTS.json is empty");
  }

  let data: unknown;
  try {
    data = JSON.parse(raw.toString("utf8"));
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new ValidationError(`POSTS.json is not valid JSON: ${reason}`);
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new ValidationError('POSTS.json must be an object like {"posts": [...]}');
  }

  // Reject stray top-level keys so a mistyped or stale field cannot ride
  // along unnoticed next to the one field this validator actually checks.
  for (const key of Object.keys(data as Record<string, unknown>)) {
    if (key !== "posts") {
      throw new ValidationError(`POSTS.json has unexpected top-level key: ${JSON.stringify(key)}`);
    }
  }

  const posts = (data as Record<string, unknown>).posts;
  if (!Array.isArray(posts)) {
    throw new ValidationError('POSTS.json must contain a "posts" array');
  }

  for (const entry of posts) {
    if (typeof entry !== "string") {
      throw new ValidationError("every entry in \"posts\" must be a string URL");
    }
  }

  return { posts: posts as string[] };
}

/** Validate the count: between MIN_POSTS and MAX_POSTS entries. */
function validateCount(posts: string[]): void {
  if (posts.length < MIN_POSTS) {
    throw new ValidationError(`POSTS.json must contain at least ${MIN_POSTS} post URL`);
  }
  if (posts.length > MAX_POSTS) {
    throw new ValidationError(
      `POSTS.json must contain at most ${MAX_POSTS} post URLs, got ${posts.length}`,
    );
  }
}

/** Parse one URL, extracting handle and numeric status id. */
function parsePostUrl(url: string): ParsedPost {
  // The anchored pattern below already rejects these, but name them
  // explicitly: a copied share link (?s=20, #fragment, /photo/1) must be
  // cleaned to the canonical status URL before it is submitted.
  if (url.includes("?") || url.includes("#")) {
    throw new ValidationError(
      `post URL must not contain a query string or fragment: ${JSON.stringify(url)}`,
    );
  }
  const match = POST_URL_PATTERN.exec(url);
  if (!match) {
    throw new ValidationError(
      `invalid post URL: ${JSON.stringify(url)} ` +
        "(expected https://x.com/<handle>/status/<numeric id>)",
    );
  }
  return { url, handle: match[1], id: match[2] };
}

/**
 * All posts must belong to @Arifegy2. X handles are case-insensitive, so
 * "@arifegy2" and "@Arifegy2" are the same account; any other handle,
 * however well-formed, is not this entry.
 */
function validateExpectedHandle(parsed: ParsedPost[]): string {
  for (const post of parsed) {
    if (post.handle.toLowerCase() !== EXPECTED_HANDLE.toLowerCase()) {
      throw new ValidationError(
        `all posts must belong to @${EXPECTED_HANDLE}; found @${post.handle} in ${post.url}`,
      );
    }
  }
  return EXPECTED_HANDLE;
}

/** No two posts may share the same status id. */
function validateNoDuplicateIds(parsed: ParsedPost[]): void {
  const seen = new Set<string>();
  for (const post of parsed) {
    if (seen.has(post.id)) {
      throw new ValidationError(`duplicate post id in POSTS.json: ${post.id}`);
    }
    seen.add(post.id);
  }
}

/**
 * Every id must be newer than the pool floor post and the list must be in
 * strictly increasing id order (the order the quotes were posted). This
 * catches stale posts from an earlier round and a shuffled/duplicated
 * list. BigInt throughout: these ids overflow safe Number precision.
 */
function validateIdFloorAndOrder(parsed: ParsedPost[]): void {
  let previous: bigint | null = null;
  for (const post of parsed) {
    if (post.id.length > 1 && post.id.startsWith("0")) {
      throw new ValidationError(`post id must not have a leading zero: ${post.id}`);
    }
    const id = BigInt(post.id);
    if (id <= POOL_FLOOR_ID) {
      throw new ValidationError(
        `post id ${post.id} is not newer than the pool floor post ${POOL_FLOOR_ID.toString()}`,
      );
    }
    if (previous !== null && id <= previous) {
      throw new ValidationError(
        `post ids must be in strictly increasing order; ${post.id} follows ${previous.toString()}`,
      );
    }
    previous = id;
  }
}

/** Full validation pipeline; returns the parsed posts and their handle. */
function validatePosts(posts: string[]): { parsed: ParsedPost[]; handle: string } {
  validateCount(posts);
  const parsed = posts.map(parsePostUrl);
  const handle = validateExpectedHandle(parsed);
  validateNoDuplicateIds(parsed);
  validateIdFloorAndOrder(parsed);
  return { parsed, handle };
}

/** Copy the raw POSTS.json bytes into the output directory. */
function writeOutput(raw: Buffer, outputDir: string): string {
  mkdirSync(outputDir, { recursive: true });
  const outputPath = join(outputDir, "POSTS.json");
  writeFileSync(outputPath, raw);
  return outputPath;
}

/** Deterministic summary: same input always prints the same lines. */
function printSummary(handle: string, parsed: ParsedPost[]): void {
  const lines: string[] = [];
  lines.push(`handle: @${handle}`);
  lines.push(`posts: ${parsed.length}`);
  for (const post of parsed) {
    lines.push(`- ${post.id} ${post.url}`);
  }
  process.stdout.write(lines.join("\n") + "\n");
}

function main(): number {
  const botDir = resolveBotDir();
  const raw = readPostsFile(botDir);
  const { posts } = parsePostsFile(raw);
  const { parsed, handle } = validatePosts(posts);

  const outputDir = resolveOutputDir();
  writeOutput(raw, outputDir);
  printSummary(handle, parsed);
  return 0;
}

try {
  process.exitCode = main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`error: ${message}\n`);
  process.exitCode = 1;
}
