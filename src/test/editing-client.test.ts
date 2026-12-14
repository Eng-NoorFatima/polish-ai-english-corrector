import { afterEach, describe, expect, it, vi } from "vitest";
import { requestEdit } from "@/lib/editing-client";
import { blockedResult } from "@/lib/editing";
const input = { text: "Hello", tone: "Standard", dialect: "US" } as const;
afterEach(() => vi.unstubAllGlobals());
describe("Editing response transport", () => {
  it("handles streamed events split across byte chunks", async () => {
    const wire =
      JSON.stringify({ type: "first-token" }) +
      "\n" +
      JSON.stringify({
        type: "result",
        result: { ...blockedResult(), guardrailMessage: "Editing only." },
        estimatedInputTokens: 4,
        estimatedOutputTokens: 5,
        source: "model",
      }) +
      "\n";
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(c) {
                const e = new TextEncoder();
                c.enqueue(e.encode(wire.slice(0, 17)));
                c.enqueue(e.encode(wire.slice(17)));
                c.close();
              },
            }),
          ),
      ),
    );
    const response = await requestEdit(input);
    expect(response.result.guardrailTriggered).toBe(true);
    expect(response.telemetry.inputTokens).toBe(4);
    expect(response.telemetry.outputTokens).toBe(5);
    expect(response.telemetry.firstTokenMs).not.toBeNull();
  });
  it("surfaces terminal stream errors instead of fabricated corrections", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ type: "error", error: "AI credits have run out." }) + "\n"),
      ),
    );
    await expect(requestEdit(input)).rejects.toThrow("AI credits have run out.");
  });
  it("rejects invalid JSON result contracts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ type: "result", result: { corrected: "bad" } }) + "\n"),
      ),
    );
    await expect(requestEdit(input)).rejects.toThrow();
  });
  it("preserves readable input validation errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: "Text is too long." }, { status: 400 })),
    );
    await expect(requestEdit(input)).rejects.toThrow("Text is too long.");
  });
});
