<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Fusion physics lives in plain TS (`src/lib/physics.ts`, tested); the 3D scene only reads it via a ref — keeps the model testable and React renders out of the frame loop.
- AI agents run through one server function (`src/lib/ai.functions.ts`) using the AI Gateway SDK — keeps prompts and keys server-side.
- The hive engine (`src/lib/hive/engine.ts`, `model.ts`) is pure deterministic math with no AI Gateway calls, so it can run every minute at no AI cost; the DB runner (`run.server.ts`) only loads/saves and holds a single-flight lock row.
- The lab displays the hive-selected design read-only and shares the hive's power-balance integrator; this prevents manual parameter drift and conflicting physics results.
- Discovery evidence lives in cycle-report data and rendered Markdown; versioned metrics invalidate cached scores when the physics changes so old records cannot dominate a corrected model.
- Scientific audits run once on the best saved design, outside swarm scoring, using a separate midpoint solver and simulation-only reduced-order control trials; verification must not slow every candidate or imply experimental validation.
- New cycle reports retain replay inputs, all candidate records, Pareto tradeoffs and scientific evidence without pruning; immutable historical reports separate results by model version.
- All six deterministic specialists review every hive cycle through the pure specialist coordinator; jointly screened paired probes supply persisted next-cycle bias, keeping recurring analysis free of language-model inference.
- Discovery pipeline (`src/lib/hive/discovery.ts`) runs once per cycle after scoring and writes to an upserted ledger keyed by hypothesis, so repeat tests accumulate history instead of duplicating rows.
- Saved cycle reports are immutable completion checkpoints; recover state from them before new computation, guard lease release by ownership, and deduplicate ledger retries by cycle to preserve evidence.
