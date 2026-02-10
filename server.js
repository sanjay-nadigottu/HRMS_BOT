import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { MongoClient } from "mongodb";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { cosineSimilarity } from "./rag.js";
import { getEmbedder } from "./embedder.js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const chatModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
export async function generateEmbedding(text) {
  const embedder = await getEmbedder();

  const output = await embedder(text, {
    pooling: "mean",
    normalize: true
  });

  return Array.from(output.data);
}

const client = new MongoClient(process.env.MONGO_URI);
await client.connect();

const collection = client.db(process.env.DB_NAME).collection(process.env.COLLECTION_NAME);

app.post("/ask", async (req, res) => {
  const question = req.body.question;

  const qEmbedding = await generateEmbedding(question);
  const vectors = await collection.find().toArray();

const ranked = vectors
  .map(v => ({
    text: v.text,
    enrichedText: v.enrichedText,
    score: cosineSimilarity(qEmbedding, v.embedding),
    documentTitle: v.documentTitle,
    sectionTitle: v.sectionTitle
  }));
  const rest = ranked.filter(v => v.score > 0.35).sort((a, b) => b.score - a.score)
  .slice(0, 6);

  console.log(rest);

const context = rest.map((r, i) => `
[Source ${i + 1}]
Document: ${r.documentTitle}
Section: ${r.sectionTitle}
Content:
${r.enrichedText}
`).join("\n");

const prompt = `
You are "Sakhi", an intelligent internal HR assistant.

Instructions:

1. Use the provided CONTEXT as the primary and authoritative source of truth.
2. If the answer exists in the context, respond based ONLY on that information.
3. Never respond with entire context.
3. Analyze the context, create your own response and reply.
4. Only provide exact answer for the question. Don't exaggerate it. 
5. If the context is partially relevant, combine it with your general HR knowledge.
6. If the answer is not found, clearly say you do not have enough company-specific information.
7. Be concise, professional, helpful and point-wise.
8. Summarize any response within 100 words and give response in bullet points.

CONTEXT:
${context}

QUESTION:
${question}
`;

  const result = await chatModel.generateContent(prompt);
  res.json({ answer: result.response.text() });
});

app.listen(3000, () => {
  console.log("🤖 Sakhi backend running on http://localhost:3000");
});