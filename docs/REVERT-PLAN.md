# Revert plan: give back what we took away from the main project

Written 2026-12-03. These changes were made to fight the Disk IO / memory problem on the main Supabase project
(`lbkpdepqymfjgmoouafv`). Once the second project's collector has taken over the heavy work and the main project has been
measured again, put them back **one at a time, in this order, and measure after each** (swap used, Disk IO line, WAL per 5 minutes).

| # | Change we made | Why it can be felt | How to put it back |
|---|---|---|---|
| 1 | PostgREST connection pool set to 6 (was automatic, about 11) | Pages can be slightly slower for a moment when many people load at once | Run workflow `security-audit` with mode `poolunset` |
| 2 | Coin heartbeat 60 min (was 20) and tiny price moves (< 0.1%) skipped outside the top 300 | Small coins' prices / "updated" time move less often | Run `sql/coin-heartbeat-rollback.sql` (mode: add a mode that runs it, or paste it in the SQL editor) |
| 3 | fast-alerts asks for the alert list every 30 s (was 6 s) | A brand-new alert starts being watched up to 30 s later | In `supabase/functions/fast-alerts/index.ts` set `REFRESH_MS = 6000`, push (auto-deploys) |
| 4 | Chart lines rebuilt every 2 h (was every 30 min) | The 7-day chart line refreshes less often | `select cron.alter_job((select jobid from cron.job where jobname='own-rebuild'), schedule := '25 * * * *')` or the old value |

Leave as they are (harmless): the 5-minute jobs started at different minutes (`sql/io-relief-rollback.sql` would undo it),
fast-alerts triggered once a minute with a 55 s run, and the two collector scratch tables set to unlogged.

Other rollbacks: `sql/history-retention-rollback.sql`, `sql/unlogged-test-tables-rollback.sql`, `supabase/rollback/fast-alerts-before.ts`,
`sql/p2/shadow-rollback.sql` (mode `shadowoff`).

If the memory warning comes back after a step, undo that step and stop there.
