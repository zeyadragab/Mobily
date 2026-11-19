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
