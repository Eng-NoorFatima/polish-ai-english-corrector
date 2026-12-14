# Polish — AI English Corrector

[GitHub repository](https://github.com/Eng-NoorFatima/polish-ai-english-corrector)

Polish is a full-stack English editing workspace for non-native speakers. It returns a faithful **Corrected** version, a fluent **Polished** alternative, and concise **What changed** explanations. The interface also provides word-level diffs, category filtering, copy actions, tone and dialect controls, and an evidence-based evaluation runner.

## Architecture

```text
React session UI
  → POST /api/chat (text + tone + dialect)
  → Zod input validation and local injection screening
  → Lovable AI Gateway
  → Gemini 3.8 Flash with a strict JSON schema
  → Server-side Zod response validation
  → NDJSON first-token / result / error events
  → Response cards, client-side word diff, and telemetry
```

- **Frontend:** React 19, TypeScript, TanStack Start, TanStack Query, and Tailwind CSS v4.
- **Server:** A TanStack Start server route validates input, calls the model, validates the final JSON, and streams NDJSON events. Invalid or raw model output is never rendered as a successful edit.
- **Shared contract:** `src/lib/editing.ts` defines the input/result schemas, model prompt, guardrail result, and word-diff algorithm used by the API, UI, and tests.
- **State:** Chat and benchmark state are session-only. Submitted text is not persisted in browser storage, and no database is required.

## AI editing pipeline

- **Gemini 3.8 Flash structured output:** The gateway requests strict JSON containing `guardrailTriggered`, `guardrailMessage`, `corrected`, `polished`, and categorized `changes`. The server parses and validates the completed response before emitting it.
- **Tone and dialect routing:** Every request carries one tone (`Standard`, `Professional`, `Academic`, or `Concise`) and one English dialect (`US` or `UK`). These options shape the same Gemini editing pipeline rather than selecting different models.
- **Prompt-injection guardrails:** A local heuristic screens common instruction-override and prompt-extraction patterns. The system prompt treats submitted text as untrusted data and restricts the model to English editing. Refusals contain a warning and no edits. These layered controls reduce risk but are not a guarantee against every adversarial input.
- **Client-side word diffs:** A deterministic LCS-based diff highlights additions and removals between the submitted and corrected text without another model call.
- **LLMOps telemetry:** The UI records first-token latency, total round-trip latency, response source (`model` or `local`), and estimated input/output tokens. Token counts are character-based estimates, not provider-reported usage.
- **Honest evaluations:** Benchmark scores appear only after executed assertions complete. Local guardrail tests are identified separately from model-backed tests; a small benchmark is not a general accuracy guarantee.

## Local setup

Prerequisites: a current Node.js LTS release or Bun, plus a Lovable API key for model-backed editing.

```bash
git clone https://github.com/Eng-NoorFatima/polish-ai-english-corrector.git
cd polish-ai-english-corrector
bun install
cp .env.example .env
```

Set `LOVABLE_API_KEY` in `.env` to your own key, then start the development server:

```bash
bun run dev
```

Open the local URL printed by Vite. Keep `.env` local and never expose private server credentials through `VITE_*` variables.

Using npm instead:

```bash
npm install
npm run dev
```

## Verification

```bash
bun run test
bun run build
```

The test suite covers editing contracts, guardrails, diffs, streaming client behavior, and routing. Use the in-app **Evals** view to execute the live benchmark; no evaluation score is claimed before a run.

## Project layout

```text
src/routes/index.tsx       Editing workspace and evaluation interface
src/routes/api/chat.ts     Validated Gemini streaming endpoint
src/lib/editing.ts         Shared schemas, prompt, guardrails, and diff
src/lib/editing-client.ts  NDJSON client and browser telemetry
src/lib/evals.ts           Benchmark cases and deterministic assertions
src/test/                  Contract, client, and routing tests
```
