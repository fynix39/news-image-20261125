// news-image-20261125 — front page for Wednesday 25 November 2026.
//
// The image lives in entry.png beside this file. It was drawn in code
// (PIL) during the build: a newspaper front page with 35 stories from
// Wednesday 25 November 2026, all date-checked against Tier 1/2 sources.
//
// This program validates the image against the competition gate and
// delivers it to the output directory:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Node 22, standard library only, no network, deterministic: the same
// input bytes always produce the same output bytes.

import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE_PATH = join(HERE, "entry.png");
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const OUTPUT_PATH = join(OUTPUT_DIR, "entry.png");

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const MAX_BYTES = 1024 * 1024;
const MAX_SIDE = 1024;

function fail(message) {
  throw new Error(`entry.png rejected: ${message}`);
}

// Walk the PNG chunk list: every chunk must fit inside the buffer, the
// first chunk must be IHDR, and the file must end with IEND. Returns the
// image dimensions from IHDR.
function inspectPng(bytes) {
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    fail("bad PNG signature");
  }
  if (bytes.length > MAX_BYTES) {
    fail(`${bytes.length} bytes exceeds the 1 MiB limit`);
  }
  let offset = 8;
  let first = true;
  let width = 0;
  let height = 0;
  let sawIend = false;
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.subarray(offset + 4, offset + 8).toString("latin1");
    const dataEnd = offset + 12 + length;
    if (dataEnd > bytes.length) {
      fail(`chunk ${type} overruns the file`);
    }
    if (first && type !== "IHDR") {
      fail("first chunk is not IHDR");
    }
    if (type === "IHDR") {
      if (length !== 13) fail("IHDR has the wrong length");
      width = bytes.readUInt32BE(offset + 8);
      height = bytes.readUInt32BE(offset + 12);
    }
    if (type === "IEND") {
      sawIend = true;
      if (dataEnd !== bytes.length) fail("trailing bytes after IEND");
      break;
    }
    first = false;
    offset = dataEnd;
  }
  if (!sawIend) fail("no IEND chunk");
  if (width === 0 || height === 0) fail("no dimensions in IHDR");
  if (width > MAX_SIDE || height > MAX_SIDE) {
    fail(`dimensions ${width}x${height} exceed 1024x1024`);
  }
  return { width, height };
}

const bytes = await readFile(SOURCE_PATH);
const { width, height } = inspectPng(bytes);

await mkdir(OUTPUT_DIR, { recursive: true });
await writeFile(OUTPUT_PATH, bytes);

const delivered = await readFile(OUTPUT_PATH);
if (!delivered.equals(bytes)) {
  fail("output bytes differ from entry.png");
}

const sha256 = createHash("sha256").update(delivered).digest("hex");
console.log(
  JSON.stringify({
    output: OUTPUT_PATH,
    bytes: bytes.length,
    width,
    height,
    sha256,
  }),
);
