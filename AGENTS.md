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

- Demo readings use `FloodDataSource` in src/lib/floodguard/data.ts; real monitoring uses server query DTOs with no demo fallback, to keep provenance explicit.
- FloodGuard remains a single-page Russian app at `/`; measurement mode and real station/history filters live in URL search state.
- Leaflet map is lazy-loaded behind `<ClientOnly>` because Leaflet touches `window` during import (breaks SSR).
- AI assistant streams via src/routes/api/assistant.ts (Gateway SDK, plain-text stream); widget in src/components/floodguard/Assistant.tsx keeps one in-memory conversation — keeps model calls server-side.

- Controller ingestion lives at /api/public/sensor-readings; station-specific token hashes and atomic SQL ingestion enforce authentication, revocation, deduplication and rate limits, never browser writes.
- Real readings use RLS-respecting publishable-key server reads and SQL hourly aggregates; no administrative client for display, to preserve access rules and completeness.
