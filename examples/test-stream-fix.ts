import { qwen } from "../src/index.ts";
import { streamText } from "ai";
import "dotenv/config";

async function test() {
  console.log("Testing stream...");
  try {
    const result = await streamText({
      model: qwen("qwen-plus"),
      prompt: "Say Hello",
    });
    for await (const delta of result.textStream) {
      process.stdout.write(delta);
    }
    console.log("\nSuccess");
  } catch (e) {
    console.error("Error:", e);
  }
}
test();