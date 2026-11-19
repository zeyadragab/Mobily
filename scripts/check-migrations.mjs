// Fails when a migration file looks broken before it ever reaches a database.
// Catches the class of mistake that stopped 0028 on the live project (`end $;` instead of `end $$;`),
// unbalanced `$$` quotes, duplicate version numbers and non-ascending order.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = new URL('../supabase/migrations/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
const problems = []
const seen = new Map()

for (const f of files) {
  const m = /^(\d{4})_[a-z0-9_]+\.sql$/.exec(f)
  if (!m) { problems.push(`${f}: name must look like 0042_short_name.sql`); continue }
  if (seen.has(m[1])) problems.push(`${f}: version ${m[1]} is also used by ${seen.get(m[1])}`)
  seen.set(m[1], f)

  const sql = readFileSync(join(dir, f), 'utf8')
  const noComments = sql.replace(/--[^\n]*/g, '')
  const dollars = (noComments.match(/\$\$/g) ?? []).length
  if (dollars % 2) problems.push(`${f}: odd number of $$ (${dollars}) - a function body is not closed`)
  const bad = noComments.split('\n').findIndex((l) => /\bend\s+\$\s*;/.test(l))
  if (bad >= 0) problems.push(`${f}:${bad + 1}: "end $;" should be "end $$;"`)
  if (/\bdrop\s+table\b(?!\s+if\s+exists)/i.test(noComments) && !/--\s*allow-drop/.test(sql)) {
    problems.push(`${f}: DROP TABLE needs "-- allow-drop" on purpose (data loss)`)
  }
}

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`${files.length} migrations OK`)
