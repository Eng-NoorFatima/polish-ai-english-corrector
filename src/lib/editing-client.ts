import { resultSchema, type EditingInput, type EditingResult } from "./editing";
export type Telemetry = {
  firstTokenMs: number | null;
  totalMs: number;
  inputTokens: number;
  outputTokens: number;
  source: "model" | "local";
};
export async function requestEdit(
  input: EditingInput,
): Promise<{ result: EditingResult; telemetry: Telemetry }> {
  const start = performance.now();
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.error ?? "The editor is unavailable.");
  }
  if (!response.body) throw new Error("The response was empty.");
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let buffer = "",
    firstTokenMs: number | null = null;
  let final: { result: EditingResult; telemetry: Telemetry } | undefined;
  function consume(line: string) {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.type === "error") throw new Error(event.error);
    if (event.type === "first-token") firstTokenMs = Math.round(performance.now() - start);
    if (event.type === "result")
      final = {
        result: resultSchema.parse(event.result),
        telemetry: {
          firstTokenMs,
          totalMs: Math.round(performance.now() - start),
          inputTokens: event.estimatedInputTokens ?? 0,
          outputTokens: event.estimatedOutputTokens ?? 0,
          source: event.source === "local" ? "local" : "model",
        },
      };
  }
  for (;;) {
    const { value, done } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) consume(line);
  }
  consume(buffer);
  if (!final) throw new Error("The editor returned no result.");
  final.telemetry.totalMs = Math.round(performance.now() - start);
  return final;
}
