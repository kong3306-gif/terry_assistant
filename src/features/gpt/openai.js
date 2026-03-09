import OpenAI from "openai";
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function askGPT(prompt, history = []) {
  const messages = [...history, { role: "user", content: prompt }];

  const response = await openai.chat.completions.create({
    model: "gpt-4.1",
    messages,
    temperature: 0.7,
    max_tokens: 1000
  });

  return response.choices[0].message.content;
}
