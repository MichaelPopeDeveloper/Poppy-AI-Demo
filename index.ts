import { generateText } from "ai";

const { text } = await generateText({
  model: "anthropic/claude-3.5-haiku",
  prompt: "How much wood could a wood chuck chuck?"
});

console.log(text);
