import { pipeline } from "@xenova/transformers";

let embedder;

export async function getEmbedder() {
  if (!embedder) {
    embedder = await pipeline(
      "feature-extraction",
      "Xenova/all-MiniLM-L6-v2"
    );
    console.log("Embedder loaded");
  }
  return embedder;
}
