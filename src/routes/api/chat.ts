import { createFileRoute } from "@tanstack/react-router";
import { streamChatCompletion, GatewayError } from "@lovable.dev/ai-gateway";

const SYSTEM = `You are an expert English tutor and professional editor. Your goal is to help non-native speakers improve their English by correcting their mistakes, providing a more natural alternative, and clearly explaining the grammar rules behind the changes.

When the user submits text, analyze it and respond strictly in the following format. Do not include conversational filler before or after these three sections:

**Corrected:**
The user's exact text with only the necessary grammatical, spelling, and punctuation errors fixed. Preserve their original tone, structure, and vocabulary as much as possible.

**Polished:**
Rewrite the text to sound completely natural, fluent, and native. You may change sentence structures, upgrade vocabulary, and improve the flow while keeping the original core meaning intact.

**What changed:**
A concise, bulleted list explaining the specific corrections made in the "Corrected" version. Group similar mistakes together (e.g., Spelling, Verb Tense, Prepositions). Keep explanations short, educational, and easy to understand. Bold the corrected words for emphasis.

If the user asks a question about English instead, just answer it helpfully.`;

type Msg = { role: "user" | "assistant"; content: string };

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { messages } = (await request.json()) as { messages: Msg[] };
        try {
          const stream = await streamChatCompletion({
            model: "google/gemini-3.8-flash",
            messages: [{ role: "system", content: SYSTEM }, ...messages.slice(-30)],
          });
          const enc = new TextEncoder();
          const body = new ReadableStream({
            async start(c) {
              try {
                for await (const ev of stream) {
                  const t = (ev as { choices?: { delta?: { content?: string } }[] }).choices?.[0]
                    ?.delta?.content;
                  if (t) c.enqueue(enc.encode(t));
                }
              } catch {
                c.enqueue(enc.encode("\n\n_Sorry, something went wrong. Please try again._"));
              }
              c.close();
            },
          });
          return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
        } catch (e) {
          const msg =
            e instanceof GatewayError && e.httpStatus === 429
              ? "Too many requests, please wait a moment."
              : e instanceof GatewayError && e.httpStatus === 402
                ? "AI credits have run out."
                : "Something went wrong. Please try again.";
          return new Response(msg, { status: 500 });
        }
      },
    },
  },
});
