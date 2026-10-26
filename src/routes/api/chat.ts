import { createFileRoute } from "@tanstack/react-router";
import { streamChatCompletion, GatewayError } from "@lovable.dev/ai-gateway";

const SYSTEM = `You are Polish, a friendly English writing coach.
The user sends rough English messages or paragraphs. Reply in markdown with:
**Corrected:** the fixed version (keep their meaning and tone).
**Polished:** a more natural, fluent version.
**What changed:** 2-4 short bullet points explaining key fixes.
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
