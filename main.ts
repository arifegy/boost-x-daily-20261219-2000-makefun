import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PLAY_CODE = "makefun-caboose-manatee-crescent";
const FLOOR_ID = 2130763312912814529n;

interface Expected {
  poolId: bigint;
  quoteUrl: string;
  text: string;
}

const EXPECTED: Expected[] = [
  {
    poolId: 2134561673784774671n,
    quoteUrl: "https://x.com/Arifegy2/status/2134589229967855770",
    text: "One person shipped SpaceJump on a Mac with Claude Code — now your agent can build Rego in plain JavaScript for a shot at $250 in USDC. That is the make.fun playbook: small tools, real rewards. @makefunai makefun-caboose-manatee-crescent",
  },
  {
    poolId: 2134561356611563936n,
    quoteUrl: "https://x.com/Arifegy2/status/2134589446972711316",
    text: "Philipp Schickling turned naming your Mac desktops into $10.4K of one-time purchases with SpaceJump, built in Claude Code. Tiny problem, paying customers — exactly what make.fun celebrates. @makefunai makefun-caboose-manatee-crescent",
  },
  {
    poolId: 2134494354144416125n,
    quoteUrl: "https://x.com/Arifegy2/status/2134589634260959562",
    text: "Build just one leaf of Rego in JavaScript with your agent and earn USDC for it. make.fun is turning tiny, well-scoped builds into paid work — who is shipping the next leaf? @makefunai makefun-caboose-manatee-crescent",
  },
  {
    poolId: 2134494021510918246n,
    quoteUrl: "https://x.com/Arifegy2/status/2134589851559493725",
    text: "Sebastian Volkis vibe coded CodeSpring to $250K ARR before hiring his first developer. A mind-map planner for AI agents, built solo first — that is the make.fun era in one story. @makefunai makefun-caboose-manatee-crescent",
  },
];

const here = dirname(fileURLToPath(import.meta.url));
const errors: string[] = [];

// Baca POSTS.json di direktori yang sama dengan main.ts.
let posts: unknown = null;
try {
  const raw = readFileSync(join(here, "POSTS.json"), "utf8");
  const parsed: unknown = JSON.parse(raw);
  if (
    parsed !== null &&
    typeof parsed === "object" &&
    Array.isArray((parsed as { posts?: unknown }).posts)
  ) {
    const extraKeys = Object.keys(parsed).filter((k) => k !== "posts");
    if (extraKeys.length > 0) {
      errors.push(`POSTS.json: key asing tidak diizinkan: ${extraKeys.join(", ")}`);
    }
    posts = (parsed as { posts: unknown[] }).posts;
    (posts as unknown[]).forEach((el, i) => {
      if (typeof el !== "string") {
        errors.push(`POSTS.json: posts[${i}] harus string, ditemukan ${typeof el}`);
      }
    });
  } else {
    errors.push('POSTS.json: format harus {"posts": [url, ...]}');
  }
} catch (err) {
  errors.push(`POSTS.json: gagal dibaca/diparse: ${String(err)}`);
}

const postList: unknown[] = Array.isArray(posts) ? posts : [];

// a. posts tepat 4, semua unik.
if (postList.length !== 4) {
  errors.push(`posts harus tepat 4, ditemukan ${postList.length}`);
}
if (new Set(postList).size !== postList.length) {
  errors.push("posts harus semua unik");
}

// b. Tiap URL cocok pola dan sama persis dengan quoteUrl EXPECTED seurutan.
const urlPattern = /^https:\/\/x\.com\/Arifegy2\/status\/(\d+)$/;
postList.forEach((url, i) => {
  if (typeof url !== "string" || !urlPattern.test(url)) {
    errors.push(`posts[${i}] tidak cocok pola URL: ${String(url)}`);
    return;
  }
  // Tolak query string/fragment/trailing slash secara eksplisit.
  if (/[?#]/.test(url) || url.endsWith("/")) {
    errors.push(`posts[${i}] URL tidak boleh punya query/fragment/trailing slash: ${url}`);
    return;
  }
  const expected = EXPECTED[i];
  if (expected && url !== expected.quoteUrl) {
    errors.push(
      `posts[${i}] harus persis ${expected.quoteUrl}, ditemukan ${url}`,
    );
  }
  // Quote id hasil regex harus sama dengan id di quoteUrl EXPECTED.
  if (expected) {
    const gotId = url.match(urlPattern)?.[1];
    const wantId = expected.quoteUrl.match(urlPattern)?.[1];
    if (!gotId || !wantId || BigInt(gotId) !== BigInt(wantId)) {
      errors.push(`posts[${i}] quote id ${gotId ?? "?"} != EXPECTED id ${wantId ?? "?"}`);
    }
    // Quote harus terposting sesudah target pool-nya.
    if (gotId && BigInt(gotId) <= expected.poolId) {
      errors.push(`posts[${i}] quote id ${gotId} harus > poolId ${expected.poolId}`);
    }
  }
});

// c. Tiap poolId > FLOOR_ID (BigInt), poolId unik.
const poolIds = new Set<string>();
for (const [i, entry] of EXPECTED.entries()) {
  if (entry.poolId <= FLOOR_ID) {
    errors.push(
      `EXPECTED[${i}] poolId ${entry.poolId} harus > FLOOR_ID ${FLOOR_ID}`,
    );
  }
  const key = entry.poolId.toString();
  if (poolIds.has(key)) {
    errors.push(`poolId duplikat: ${key}`);
  }
  poolIds.add(key);
}

// d. Tiap teks memuat make.fun, @makefunai, dan PLAY_CODE; teks berbeda.
// Pengetatan: panjang <= 280, tanpa whitespace ganda/awal-akhir, poolId menurun.
for (let i = 1; i < EXPECTED.length; i++) {
  if (EXPECTED[i].poolId >= EXPECTED[i - 1].poolId) {
    errors.push(`EXPECTED poolId harus menurun ketat: [${i - 1}]=${EXPECTED[i - 1].poolId} [${i}]=${EXPECTED[i].poolId}`);
  }
}
const texts = new Set<string>();
for (const [i, entry] of EXPECTED.entries()) {
  if (entry.text.length > 280) {
    errors.push(`EXPECTED[${i}] teks ${entry.text.length} karakter > 280`);
  }
  if (entry.text !== entry.text.trim() || /\s{2,}/.test(entry.text)) {
    errors.push(`EXPECTED[${i}] teks punya whitespace awal/akhir atau ganda`);
  }
  for (const needle of ["make.fun", "@makefunai", PLAY_CODE]) {
    if (!entry.text.includes(needle)) {
      errors.push(`EXPECTED[${i}] teks tidak memuat "${needle}"`);
    }
  }
  if (texts.has(entry.text)) {
    errors.push(`EXPECTED[${i}] teks duplikat dengan entri lain`);
  }
  texts.add(entry.text);
}

// e. POST_TEXTS.md ada dan memuat keempat teks persis.
const textsPath = join(here, "POST_TEXTS.md");
if (!existsSync(textsPath)) {
  errors.push("POST_TEXTS.md tidak ada");
} else {
  const md = readFileSync(textsPath, "utf8");
  for (const [i, entry] of EXPECTED.entries()) {
    if (!md.includes(entry.text)) {
      errors.push(`POST_TEXTS.md tidak memuat teks EXPECTED[${i}] persis`);
    }
  }
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`ERROR: ${error}`);
  }
  process.exit(1);
}

for (const [i, entry] of EXPECTED.entries()) {
  const match = entry.quoteUrl.match(urlPattern);
  const quoteId = match ? match[1] : "?";
  console.log(`${i + 1}. pool ${entry.poolId} quote ${quoteId}`);
}
console.log("OK");
