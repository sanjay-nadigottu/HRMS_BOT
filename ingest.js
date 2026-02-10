import fs from "fs-extra";
import path from "path";
import dotenv from "dotenv";
import { MongoClient } from "mongodb";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const embeddingModel = genAI.getGenerativeModel({ model: "text-embedding-004" });

const client = new MongoClient(process.env.MONGO_URI);
const docsPath = "../docs";

function chunkText(text, size = 500) {
  const chunks = [];
  for (let i = 0; i < text.length; i += size) {
    chunks.push(text.slice(i, i + size));
  }
  return chunks;
}

async function ingest() {
  await client.connect();
  const db = client.db(process.env.DB_NAME);
  const collection = db.collection("embeddings");

  await collection.deleteMany({});

  const files = fs.readdirSync(docsPath);

  for (const file of files) {
    const content = fs.readFileSync(path.join(docsPath, file), "utf8");
    const chunks = chunkText(content);

    for (const chunk of chunks) {
      const embedding = await embeddingModel.embedContent(chunk);

      await collection.insertOne({
        text: chunk,
        embedding: embedding.embedding.values
      });
    }
  }

  console.log("✅ RAG ingestion completed");
  process.exit();
}

ingest();
