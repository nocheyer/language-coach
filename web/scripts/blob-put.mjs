// node scripts/blob-put.mjs <file> <pathname> [contentType] → prints the stored pathname. Used by tools/episode.py.
// Everything goes to the PRIVATE Blob store; the app streams it to the owning learner through /api/media.
import { readFileSync } from "node:fs";
import { put } from "@vercel/blob";

const [file, pathname, contentType = "audio/mpeg"] = process.argv.slice(2);
const blob = await put(pathname, readFileSync(file), {
  access: "private", contentType, addRandomSuffix: true, token: process.env.BLOB_READ_WRITE_TOKEN,
});
console.log(blob.pathname);
