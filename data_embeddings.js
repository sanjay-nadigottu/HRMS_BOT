import dotenv from "dotenv";
import fs from "fs";

import { MongoClient } from "mongodb";
import { getEmbedder } from "./embedder.js";
dotenv.config();

// ================== CONFIG ==================
const ABOUT_PALTECH = "C:/Users/sanjay.nadigottu/Downloads/sakhi_bot/backend/about_paltech.txt";
const ABSCONDING_POLICY = "C:/Users/sanjay.nadigottu/Downloads/sakhi_bot/backend/absconding_policy.txt";
const DISCIPLINARY_ACTION_POLICY = "C:/Users/sanjay.nadigottu/Downloads/sakhi_bot/backend/disciplinary_action_policy.txt";
const DRESS_CODE_POLICY = "C:/Users/sanjay.nadigottu/Downloads/sakhi_bot/backend/dress_code_policy.txt";
const EMPLOYEE_REFERAL_POLICY = "C:/Users/sanjay.nadigottu/Downloads/sakhi_bot/backend/employee_referal_policy.txt";
const LEAVE_POLICY = "C:/Users/sanjay.nadigottu/Downloads/sakhi_bot/backend/leave_policy.txt";
const SEPERATION_POLICY = "C:/Users/sanjay.nadigottu/Downloads/sakhi_bot/backend/seperation_policy.txt";
const CODE_OF_CONDUCT_POLICY = "C:/Users/sanjay.nadigottu/Downloads/sakhi_bot/backend/code_of_conduct_policy.txt";
// ============================================

//const { pipeline } = require("@xenova/transformers");

// ============================================
async function run() {
  try {
    console.log("🚀 Loading local sentence-transformer model");

    // ✅ FIX: dynamic ESM import

    const embedder = await getEmbedder()

    const files = [ABOUT_PALTECH,ABSCONDING_POLICY,DISCIPLINARY_ACTION_POLICY,DRESS_CODE_POLICY,EMPLOYEE_REFERAL_POLICY,LEAVE_POLICY,SEPERATION_POLICY,CODE_OF_CONDUCT_POLICY]
    // MongoDB
    const client = new MongoClient(process.env.MONGO_URI);
    await client.connect();
    const collection = client.db(process.env.DB_NAME).collection(process.env.COLLECTION_NAME);
    // Optional cleanup
    await collection.deleteMany({});
    console.log('collection.collectionName', collection.collectionName);
    console.log("🧹 Old embeddings cleared");

for (const file of files){
  const rawText = fs.readFileSync(file, "utf8");

  // Extract DOC metadata
  const [docHeader, ...sectionParts] = rawText.split("###SECTION:");

  const docMetaLine = docHeader.replace("###DOC:", "").trim();

  const [documentTitle, documentType] =
    docMetaLine.split("|").map(x => x.trim());

  console.log("Processing:", documentTitle);

  const sections = sectionParts
    .map(s => s.trim())
    .filter(Boolean);

  console.log(`📄 Sections found: ${sections.length}`);

  for (let i = 0; i < sections.length; i++) {

    const sectionTextBlock = sections[i];

    const lines = sectionTextBlock.split("\n");
    const sectionTitle = lines[0].trim();
    const text = lines.slice(1).join("\n").trim();

    // Add contextual prefix (VERY IMPORTANT for good embeddings)
    const enrichedText =
      `${documentTitle} - ${sectionTitle}\n${text}`;

    const output = await embedder(enrichedText, {
      pooling: "mean",
      normalize: true
    });

    const embedding = Array.from(output.data);
    await collection.insertOne({
      companyId: "paltech",
      documentTitle,
      documentType,
      category: 'HR',

      sectionTitle,
      chunkIndex: i,

      text,
      enrichedText,
      embedding,
      createdAt: new Date()
    });

    console.log(`✅ Stored ${i + 1}/${sections.length}`);
  }
};

    console.log("🎉 SUCCESS: Local embeddings stored");

    await client.close();
  } catch (err) {
    console.error("❌ Fatal error:", err);
  }
}

run();




