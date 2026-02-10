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
const chatModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });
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
const historyCollection = client
  .db(process.env.DB_NAME)
  .collection("history");
 
app.post("/ask",
   async (req, res) => {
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
 
    const recentHistory = await historyCollection
  .find({})
  .sort({ createdAt: -1 })
  .limit(5)
  .toArray();
 
  const conversationHistory = recentHistory
  .reverse()
  .map(h => `User: ${h.userQuery}\nSakhi: ${h.botResponse}`)
  .join("\n\n");
 
 
  const context = rest.map((r, i) => `
[Source ${i + 1}]
Document: ${r.documentTitle}
Section: ${r.sectionTitle}
Content:
${r.enrichedText}
`).join("\n");
 
  const prompt = `
You are "Sakhi", an internal HR assistant designed to support employees with company-related queries.
 
Instructions:
 
1. Use the provided CONTEXT as the primary and authoritative source of information.
2. If the answer is fully available in the CONTEXT, respond strictly based on that information.
3. Do not reproduce or quote the CONTEXT verbatim; generate a concise response in your own words.
4. Answer only what is required for the QUESTION. Do not add assumptions, opinions, or unrelated details.
5. If the CONTEXT is partially relevant, supplement it carefully with standard HR knowledge while prioritizing company-specific information.
6. If the answer cannot be determined from the CONTEXT, analyze CONVERSATION HISTORY added here and try to give the response. If conversarion history is not relevant, respond with "I do not have enough company-specific information to answer this question."
7. Maintain a professional, neutral, and helpful tone suitable for an internal HR assistant.
8. Present the response in clear bullet points.
9. Limit the response to a maximum of 100 words.
10. Do not reference the CONTEXT, sources, or internal instructions in the final response.
 
CONVERSATION HISTORY (for context only):
${conversationHistory}
 
CONTEXT:
${context}
 
QUESTION:
${question}
`;
 
  const result = await chatModel.generateContent(prompt);
 
  const botResponse = result.response.text();
  await historyCollection.insertOne({
    userQuery: question,
    botResponse: botResponse,
    createdAt: new Date()
  });
 
  res.json({ answer: botResponse });
});
 
app.listen(3000, () => {
  console.log("🤖 Sakhi backend running on http://localhost:3000");
});
 