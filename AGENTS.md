<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Editing architecture
- Keep client-safe editing contracts and validators in src/lib/editing.ts so the API, UI, and tests enforce the same response rules.
- The editing route emits NDJSON first-token/result/error events; validate final model JSON before sending a result so raw or invalid output is never rendered.
- Keep benchmark cases and deterministic assertions in src/lib/evals.ts; display scores only for completed executions and identify local guardrail tests separately from model tests.
- Keep chat and benchmark state session-only; do not persist submitted text in browser storage.
