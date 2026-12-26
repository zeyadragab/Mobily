# Deploying changes safely

The live database drifted once (migrations 0015–0041 were never applied, and 0028 had a typo). This is the routine that prevents it.

## Rules
1. **Never edit the production database by hand** (SQL editor). Every change is a numbered file in `supabase/migrations/`.
2. **Staging first.** Apply to the staging project, check it, then production.
3. Run `node scripts/check-migrations.mjs` before every commit (CI runs it too). It rejects unclosed `$$`, `end $;`, duplicate numbers and accidental `DROP TABLE`.

## Release steps
```bash
# 1. checks
node scripts/check-migrations.mjs
npm --prefix apps/admin run lint
npm --prefix apps/admin test
npm --prefix apps/admin run build

# 2. look at what production is missing (read-only)
npx supabase link --project-ref <production-ref>
npx supabase migration list --remote
npx supabase db push --remote --dry-run

# 3. apply only what the dry run lists, after a backup (Dashboard > Database > Backups)
npx supabase db push --remote

# 4. deploy the app (push to main; Vercel builds it)
```
If `db push` ever lists migrations that already exist in the database, stop. Do not push. Mark the ones that really are applied with `npx supabase migration repair --status applied <number>` and push again.

## After every release (5 minutes)
- Open the site as owner: Dashboard, Sales, Cash, Reports load with no red error box.
- Supabase Dashboard > Advisors: no new ERROR items.

## One-time owner tasks in the Supabase dashboard (cannot be done from code)
- Authentication > Providers/Policies: **enable leaked-password protection**, minimum password length 12, disable public sign-ups.
- Turn on MFA for the owner account.
- Confirm backups on the plan and do one restore test into a new project.
- Keep production data clean: no demo data (`supabase/seed_demo_cleanup.sql`) and no test accounts.

## System assistant (hybrid: offline first, Gemini as fallback)
- The chat button answers from the system's own help text in the browser (no limits, no cost). Only when nothing local fits does it call the `ai-assistant` edge function, which asks Gemini and still answers about this system only.
- The function needs a login (`verify_jwt = true`), uses the caller's roles and owner page locks, and cannot read store data or change anything.
- The Gemini key lives in `public.app_secrets` (name `gemini_api_key`, no client access, service role only). A `GEMINI_API_KEY` function secret overrides it. Never commit the key (CI runs gitleaks).
- Change or rotate the key: `update public.app_secrets set value = '<new key>' where name = 'gemini_api_key';`
- The free Gemini tier is about 5 requests/min and 20/day. Turn on billing for the Google project if the AI fallback is used daily.
- Owner tasks (owner/manager): the chat can open a smart product import (`/products?ai=import`: Excel/CSV upload, column mapping, generated SKUs and barcodes, dry-run check, then import) and turn a sentence into product-list filters (`/products?f=...`). The AI only suggests (column mapping, filter JSON via the function's `task` field: `map_columns`, `make_filter`); both are validated server-side and in the browser. Writes go through the signed-in user's own `import_catalog` RPC, never the function. Only headers plus 3 sample rows (cells cut to 40 characters) are sent to Gemini.
- Limits and roles (owner: Settings → المساعد الذكي, migration `0049`): per role, who sees the chat button and who may use the AI part; a daily AI-answer limit per person (default 20, 1–500). The window is 24h from the person's first AI answer, then the counter resets. Offline answers are free and not counted; failed AI calls are refunded. Defaults: everyone sees it, only owner/manager use the AI. The owner always keeps both. State lives in `ai_config` / `ai_usage` (service role only; RPCs `ai_consume`, `ai_refund`, `ai_my_access`, `ai_config_get/set`).
- After editing `apps/admin/src/lib/help.ts`, `roles.ts` or `sections.ts`, run `node scripts/build-ai-knowledge.mjs` and redeploy the function (CI fails if `knowledge.ts` is stale).
