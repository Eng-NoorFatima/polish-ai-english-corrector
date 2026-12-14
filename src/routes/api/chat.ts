import { createFileRoute } from "@tanstack/react-router";
import { streamChatCompletion, GatewayError } from "@lovable.dev/ai-gateway";
import {
  inputSchema,
  resultSchema,
  JSON_SCHEMA,
  systemPrompt,
  hasInjection,
  blockedResult,
} from "@/lib/editing";

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (Number(request.headers.get("content-length")) > 20000)
          return Response.json(
            { error: "Please keep your text under 3,000 characters." },
            { status: 413 },
          );
        let raw: unknown;
        try {
          const body = await request.text();
          if (body.length > 20000)
            return Response.json({ error: "Request is too large." }, { status: 413 });
          raw = JSON.parse(body);
        } catch {
          return Response.json({ error: "Please send valid JSON." }, { status: 400 });
        }
        const input = inputSchema.safeParse(raw);
        if (!input.success)
          return Response.json(
            { error: "Enter 1–3,000 characters and choose a valid tone and dialect." },
            { status: 400 },
          );
        const enc = new TextEncoder();
        const body = new ReadableStream<Uint8Array>({
          async start(controller) {
            const emit = (event: unknown) =>
              controller.enqueue(enc.encode(JSON.stringify(event) + "\n"));
            try {
              if (hasInjection(input.data.text)) {
                emit({
                  type: "result",
                  result: blockedResult(),
                  estimatedInputTokens: 0,
                  source: "local",
                });
              } else {
                const prompt = systemPrompt(input.data);
                const stream = await streamChatCompletion({
                  model: "google/gemini-3.8-flash",
                  messages: [
                    { role: "system", content: prompt },
                    { role: "user", content: input.data.text },
                  ],
                  response_format: {
                    type: "json_schema",
                    json_schema: { name: "english_edit", strict: true, schema: JSON_SCHEMA },
                  },
                });
                let output = "",
                  first = true;
                for await (const event of stream) {
                  const text = event.choices?.[0]?.delta?.content;
                  if (text) {
                    if (first) {
                      emit({ type: "first-token" });
                      first = false;
                    }
                    output += text;
                  }
                }
                const result = resultSchema.parse(JSON.parse(output));
                emit({
                  type: "result",
                  result,
                  estimatedInputTokens: Math.ceil(
                    (prompt.length + input.data.text.length + JSON.stringify(JSON_SCHEMA).length) /
                      4,
                  ),
                  estimatedOutputTokens: Math.ceil(output.length / 4),
                  source: "model",
                });
              }
            } catch (error) {
              console.error(
                "Polish inference failed",
                error instanceof GatewayError
                  ? { code: error.code, status: error.httpStatus, ids: error.ids }
                  : { kind: "invalid-output-or-application-error" },
              );
              emit({
                type: "error",
                error:
                  error instanceof GatewayError && error.httpStatus === 429
                    ? "Too many requests. Please wait before trying again."
                    : error instanceof GatewayError && error.httpStatus === 402
                      ? "AI credits have run out."
                      : "The editor could not return a valid result. Please try again.",
              });
            } finally {
              controller.close();
            }
          },
        });
        return new Response(body, {
          headers: {
            "Content-Type": "application/x-ndjson; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
