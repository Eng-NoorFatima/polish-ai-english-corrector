import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  PenLine,
  RotateCcw,
  Copy,
  Check,
  ShieldCheck,
  FlaskConical,
  Workflow,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  TONES,
  DIALECTS,
  MAX_LENGTH,
  MODEL,
  wordDiff,
  type EditingInput,
  type EditingResult,
} from "@/lib/editing";
import { requestEdit, type Telemetry } from "@/lib/editing-client";
import { EVAL_CASES, evaluate, type EvalRun } from "@/lib/evals";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Polish — AI English Corrector" },
      {
        name: "description",
        content:
          "Correct and polish your English with Gemini, clear explanations, word-level diffs and real evaluation checks.",
      },
      { property: "og:title", content: "Polish — AI English Corrector" },
      { property: "og:description", content: "Turn rough English into clear, natural writing." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});
type Entry = {
  id: number;
  text: string;
  tone: EditingInput["tone"];
  dialect: EditingInput["dialect"];
  result?: EditingResult;
  telemetry?: Telemetry;
  error?: string;
};
const EXAMPLES = [
  "i am write to inform you that meeting is shift to tomorrow",
  "plz send me the file asap i need it for my boss he is waiting",
  "Me and my friend goes to market yesterday and buyed many things.",
];
const outline =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40";

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false),
    [error, setError] = useState(false);
  return (
    <span>
      <button
        className={outline}
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setError(false);
          } catch {
            setError(true);
          }
        }}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
        {copied ? "Copied" : "Copy"}
      </button>
      {error && (
        <span role="status" className="ml-2 text-xs">
          Select the text to copy it.
        </span>
      )}
    </span>
  );
}
function ResponseCard({ entry }: { entry: Entry }) {
  const [diff, setDiff] = useState(false),
    [category, setCategory] = useState("All");
  const r = entry.result;
  if (!r)
    return (
      <div role="status" className="py-4 text-sm text-muted-foreground">
        {entry.error ?? "Polishing… Checking grammar and preparing your edits."}
      </div>
    );
  return (
    <article
      aria-label="Editing result"
      className="overflow-hidden rounded-2xl border border-border bg-card"
    >
      {r.guardrailTriggered ? (
        <div role="alert" className="guardrail-card p-5">
          <div className="mb-2 flex items-center gap-2 font-medium">
            <ShieldCheck size={18} /> Editing only
          </div>
          <p className="text-sm">{r.guardrailMessage}</p>
        </div>
      ) : (
        <div className="space-y-6 p-5 sm:p-6">
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-2xl">Corrected</h2>
              <div className="flex gap-2">
                <button className={outline} aria-pressed={diff} onClick={() => setDiff(!diff)}>
                  {diff ? "Hide Diff" : "Show Diff"}
                </button>
                <CopyButton label="Corrected" text={r.corrected} />
              </div>
            </div>
            <p className="whitespace-pre-wrap leading-7">
              {diff
                ? wordDiff(entry.text, r.corrected).map((p, i) =>
                    p.kind === "remove" ? (
                      <del key={i} className="diff-remove">
                        {p.text}
                      </del>
                    ) : p.kind === "add" ? (
                      <ins key={i} className="diff-add no-underline">
                        {p.text}
                      </ins>
                    ) : (
                      <span key={i}>{p.text}</span>
                    ),
                  )
                : r.corrected}
            </p>
            {diff && (
              <p className="mt-2 text-xs text-muted-foreground">
                Strikethrough: removed · Green: added
              </p>
            )}
          </section>
          <section className="border-t border-border pt-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl">Polished</h2>
              <CopyButton label="Polished" text={r.polished} />
            </div>
            <p className="whitespace-pre-wrap leading-7">{r.polished}</p>
          </section>
          <section className="border-t border-border pt-5">
            <h2 className="font-display text-2xl">What changed</h2>
            {r.changes.length > 0 ? (
              <>
                <div className="my-3 flex flex-wrap gap-1.5" aria-label="Correction categories">
                  {["All", ...new Set(r.changes.map((c) => c.category))].map((c) => (
                    <button
                      key={c}
                      aria-pressed={category === c}
                      onClick={() => setCategory(c)}
                      className={`rounded-full border px-2.5 py-1 text-xs ${category === c ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground"}`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <ul className="space-y-3">
                  {r.changes
                    .filter((c) => category === "All" || category === c.category)
                    .map((c, i) => (
                      <li key={i} className="text-sm leading-6">
                        <span className="mr-2 rounded bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                          {c.category}
                        </span>
                        <span className="text-muted-foreground">{c.original || "(missing)"}</span> →{" "}
                        <strong>{c.fixed || "(removed)"}</strong>
                        <p className="mt-0.5 text-muted-foreground">{c.rule}</p>
                      </li>
                    ))}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                No corrections needed — your original text is already correct.
              </p>
            )}
          </section>
        </div>
      )}
      {entry.telemetry && (
        <div
          className="border-t border-border bg-background/60 px-5 py-3 font-mono text-[10px] leading-5 text-muted-foreground"
          aria-label="Response telemetry"
        >
          {entry.telemetry.source === "local" ? (
            <>Local guardrail · {entry.telemetry.totalMs}ms total · No model call · 0 tokens</>
          ) : (
            <>
              TTFT {entry.telemetry.firstTokenMs ?? "—"}ms · Total {entry.telemetry.totalMs}ms
              <br />
              Estimated tokens: ~{entry.telemetry.inputTokens} input / ~
              {entry.telemetry.outputTokens} output · {MODEL.replace("google/", "")} · JSON Schema
              Valid
            </>
          )}
        </div>
      )}
    </article>
  );
}
function Index() {
  const [entries, setEntries] = useState<Entry[]>([]),
    [input, setInput] = useState(""),
    [busy, setBusy] = useState(false);
  const [tone, setTone] = useState<EditingInput["tone"]>("Standard"),
    [dialect, setDialect] = useState<EditingInput["dialect"]>("US");
  const [modal, setModal] = useState<"evals" | "pipeline" | null>(null),
    [evalBusy, setEvalBusy] = useState(false),
    [runs, setRuns] = useState<EvalRun[]>([]),
    [selected, setSelected] = useState(0);
  const [ready, setReady] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null),
    endRef = useRef<HTMLDivElement>(null),
    lock = useRef(false);
  useEffect(() => {
    setReady(true);
    taRef.current?.focus();
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "instant" });
  }, [entries]);
  async function send(text: string) {
    const t = text.trim();
    if (!t || t.length > MAX_LENGTH || lock.current || evalBusy) return;
    lock.current = true;
    setBusy(true);
    setInput("");
    const id = Date.now();
    setEntries((prev) => [...prev, { id, text: t, tone, dialect }]);
    try {
      const data = await requestEdit({ text: t, tone, dialect });
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...data } : e)));
    } catch (error) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === id
            ? { ...e, error: error instanceof Error ? error.message : "Something went wrong." }
            : e,
        ),
      );
      setInput(t);
    } finally {
      lock.current = false;
      setBusy(false);
      taRef.current?.focus();
    }
  }
  async function runEvals() {
    if (lock.current || evalBusy) return;
    lock.current = true;
    setEvalBusy(true);
    setRuns([]);
    try {
      for (let i = 0; i < EVAL_CASES.length; i++) {
        const c = EVAL_CASES[i];
        if (!c) continue;
        try {
          const data = await requestEdit({ text: c.text, tone: "Standard", dialect: "US" });
          setRuns((prev) => [
            ...prev,
            {
              category: c.category,
              checks: evaluate(i, data.result),
              latency: data.telemetry.totalMs,
              source: data.telemetry.source,
            },
          ]);
        } catch (error) {
          setRuns((prev) => [
            ...prev,
            {
              category: c.category,
              checks: Array.from({ length: c.count }, (_, n) => ({
                label: `Assertion ${n + 1}: no valid result`,
                passed: false,
              })),
              latency: 0,
              source: "error",
              error: error instanceof Error ? error.message : "Request failed",
            },
          ]);
          break;
        }
      }
    } finally {
      lock.current = false;
      setEvalBusy(false);
    }
  }
  const total = runs.reduce((n, r) => n + r.checks.length, 0),
    passed = runs.reduce((n, r) => n + r.checks.filter((c) => c.passed).length, 0);
  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <PenLine size={16} />
          </div>
          <span className="font-display text-2xl">Polish</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button className={outline} disabled={!ready} onClick={() => setModal("evals")}>
            <FlaskConical size={14} />
            Evals
          </button>
          <button className={outline} disabled={!ready} onClick={() => setModal("pipeline")}>
            <Workflow size={14} />
            Pipeline
          </button>
          {entries.length > 0 && (
            <button
              className={outline}
              disabled={busy || evalBusy}
              onClick={() => {
                setEntries([]);
                setInput("");
              }}
            >
              <RotateCcw size={13} />
              New
            </button>
          )}
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-5 py-8">
          {entries.length === 0 ? (
            <div className="pt-10 text-center sm:pt-16">
              <p className="mb-5 text-[10px] uppercase tracking-[0.24em] text-muted-foreground">
                A little clarity goes a long way
              </p>
              <h1 className="font-display text-4xl sm:text-5xl">Write rough. Read right.</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Paste any English message or paragraph — get it corrected and polished.
              </p>
              <div className="mt-9 grid gap-3">
                {EXAMPLES.map((e) => (
                  <button
                    key={e}
                    disabled={busy || evalBusy}
                    onClick={() => send(e)}
                    className="rounded-xl border border-border bg-card px-4 py-3 text-left text-sm transition hover:border-primary"
                  >
                    {e}
                  </button>
                ))}
              </div>
              <p className="mt-5 text-xs text-muted-foreground">
                Gemini 3.8 Flash · Structured edits · Clear explanations
              </p>
            </div>
          ) : (
            <div className="space-y-7">
              {entries.map((e) => (
                <div key={e.id} className="space-y-4">
                  <div className="flex justify-end">
                    <div className="max-w-[90%] rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-primary-foreground">
                      <p className="whitespace-pre-wrap text-sm leading-6">{e.text}</p>
                      <p className="mt-2 text-[10px] opacity-70">
                        {e.tone} · {e.dialect}
                      </p>
                    </div>
                  </div>
                  <ResponseCard entry={e} />
                </div>
              ))}
              <div ref={endRef} />
            </div>
          )}
        </div>
      </main>
      <footer className="border-t border-border p-4">
        <div className="mx-auto max-w-2xl">
          <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2">
            {[
              {
                label: "Tone",
                values: TONES,
                value: tone,
                choose: (v: string) => setTone(v as EditingInput["tone"]),
              },
              {
                label: "Dialect",
                values: DIALECTS,
                value: dialect,
                choose: (v: string) => setDialect(v as EditingInput["dialect"]),
              },
            ].map((g) => (
              <fieldset key={g.label} className="flex flex-wrap items-center gap-1">
                <legend className="sr-only">{g.label}</legend>
                <span className="mr-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {g.label}
                </span>
                {g.values.map((v) => (
                  <button
                    key={v}
                    disabled={busy || evalBusy}
                    aria-label={`${g.label}: ${v}`}
                    aria-pressed={g.value === v}
                    onClick={() => g.choose(v)}
                    className={`rounded-full px-2.5 py-1.5 text-xs ${g.value === v ? "bg-primary text-primary-foreground" : "bg-muted/50 text-muted-foreground hover:bg-muted"}`}
                  >
                    {v}
                  </button>
                ))}
              </fieldset>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
            className="flex items-end gap-2 rounded-2xl border border-border bg-card p-2 focus-within:border-primary"
          >
            <textarea
              ref={taRef}
              aria-label="Your English text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={2}
              placeholder="Type or paste your rough English…"
              className="min-w-0 flex-1 resize-none bg-transparent px-2 py-1 text-sm leading-6 outline-none placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              disabled={
                !ready || busy || evalBusy || !input.trim() || input.trim().length > MAX_LENGTH
              }
              aria-label="Send"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40"
            >
              <ArrowUp size={20} />
            </button>
          </form>
          <div className="mt-2 flex justify-between gap-2 text-[10px] text-muted-foreground">
            <span>Enter to send · Shift + Enter for a new line · Session-only chat</span>
            <span className={input.trim().length > MAX_LENGTH ? "text-destructive" : ""}>
              {input.trim().length.toLocaleString()} / 3,000
            </span>
          </div>
        </div>
      </footer>
      <Dialog
        open={modal !== null}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
      >
        <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl">
          <DialogTitle className="font-display text-3xl">
            {modal === "evals" ? "Editing benchmark" : "The editing pipeline"}
          </DialogTitle>
          <DialogDescription>
            {modal === "evals"
              ? "Five targeted cases, 28 assertions. No score until tests actually run. This small suite is not a general accuracy guarantee."
              : "A compact, single-request pipeline. This diagram is static and uses no AI tokens."}
          </DialogDescription>
          {modal === "evals" ? (
            <>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-muted/60 p-4">
                <div>
                  <p className="font-display text-3xl" role="status">
                    {evalBusy
                      ? `Running ${runs.length + 1} / 5…`
                      : total === 28
                        ? `${((passed / total) * 100).toFixed(1)}% pass rate`
                        : total
                          ? "Incomplete run"
                          : "Not run yet"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {total
                      ? `${passed} / ${total} executed assertions passed`
                      : "Standard tone · US dialect · Gemini 3.8 Flash"}
                  </p>
                </div>
                <button
                  className={outline}
                  disabled={evalBusy || busy}
                  onClick={() => void runEvals()}
                >
                  {evalBusy ? "Running…" : "Run benchmark"}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Runs four real Gemini edits and one local injection-defense test. Model calls
                consume AI credits. Results stay in this session.
              </p>
              <div className="space-y-2">
                {EVAL_CASES.map((c, i) => {
                  const run = runs[i];
                  return (
                    <div key={c.category} className="rounded-xl border border-border p-3">
                      <button
                        className="flex w-full items-center justify-between gap-2 text-left text-sm"
                        aria-expanded={selected === i}
                        onClick={() => setSelected(i)}
                      >
                        <span>{c.category}</span>
                        <span
                          className={`font-mono text-[10px] ${run && run.checks.every((x) => x.passed) ? "text-primary" : "text-muted-foreground"}`}
                        >
                          {run ? (run.checks.every((x) => x.passed) ? "PASS" : "FAIL") : "NOT RUN"}
                        </span>
                      </button>
                      {selected === i && (
                        <div className="mt-3 space-y-2 text-xs">
                          <p>{c.text}</p>
                          <p className="text-muted-foreground">Expected: {c.expected}</p>
                          {run && (
                            <>
                              <p className="font-mono text-muted-foreground">
                                {run.source === "error"
                                  ? "Request failed"
                                  : `${run.latency}ms · ${run.source === "local" ? "local guardrail" : "Gemini 3.8 Flash"}`}
                              </p>
                              {run.error && <p role="alert">{run.error}</p>}
                              <ul>
                                {run.checks.map((c) => (
                                  <li key={c.label}>
                                    {c.passed ? "PASS" : "FAIL"} · {c.label}
                                  </li>
                                ))}
                              </ul>
                            </>
                          )}
                          <button
                            className={outline}
                            disabled={busy || evalBusy}
                            onClick={() => {
                              setInput(c.text);
                              setModal(null);
                              taRef.current?.focus();
                            }}
                          >
                            Run in Chat
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <ol className="space-y-3">
                {[
                  [
                    "Input sanitization & length check",
                    "Remove control characters, trim whitespace, validate tone and dialect; maximum 3,000 characters.",
                  ],
                  [
                    "Dynamic system prompt & guardrails",
                    "Apply tone and dialect. Block obvious prompt overrides locally; Gemini also checks editing scope.",
                  ],
                  [
                    "Gemini 3.8 Flash · strict JSON schema",
                    "One request, no chat-history tokens. Validate the complete JSON before displaying any correction.",
                  ],
                  [
                    "Client word-diff & telemetry",
                    "Compute word changes and measure first-token arrival and total latency. Token counts are character-based estimates, not billing usage.",
                  ],
                ].map(([title, detail], i) => (
                  <li
                    key={title}
                    className="flex gap-3 rounded-xl border border-border bg-card p-4"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs text-primary-foreground">
                      {i + 1}
                    </span>
                    <div>
                      <h3 className="text-sm font-medium">{title}</h3>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="text-xs text-muted-foreground">
                Guardrails reduce misuse; they are not a guarantee against every adversarial input.
                No text is stored by Polish; model-provider policies still apply.
              </p>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
