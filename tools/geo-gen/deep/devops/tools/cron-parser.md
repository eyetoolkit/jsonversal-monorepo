## What the preview actually computes

The ten rows are produced by walking forward, not by doing arithmetic on the fields. The walk takes the current time with seconds zeroed, adds one minute, and tests that instant against month, then day, then hour, then minute. A match is collected, and the loop stops after ten matches or 600,000 steps — about 416 days. Both limits are visible in the output. The first candidate is the next minute boundary strictly after now, so a schedule that matches the current minute lists the following run rather than the present one. And anything sparser than the window comes back empty: `0 0 29 2 *` finds nothing inside 416 days because the next 29 February can be up to eight years away, and `0 0 1 1 *` lists the one or two new years that fall inside the window. The page reports the window it scanned rather than claiming the schedule never fires.

The cost is bounded by the step count rather than by the expression: 600,000 iterations of that loop took about 60 ms in Node 22 on the machine this was measured on, so a pathological expression cannot hang the tab. The same minute-by-minute walk explains why a 6-field expression with a non-zero seconds field still previews runs at second 00 — the seconds set is parsed and reported, but the walk never consults it.

## Daylight saving: the two columns, measured

Every row prints the browser-local wall clock beside the UTC instant. The walk advances in local time, so a transition bends the two columns in opposite directions. Measured with the browser timezone set to `America/New_York` across the 2027 transitions:

- Spring forward, 14 March 2027 at 02:00 to 03:00. Starting at 01:55, `* * * * *` lists 01:59 EST (06:59Z) and then 03:00 EDT (07:00Z): the UTC column is continuous while the wall clock jumps an hour. A schedule pinned to 02:30 shows nothing on the 14th and resumes on the 15th, because that 02:30 does not exist.
- Fall back, 7 November 2027 at 02:00 to 01:00. Starting at 01:55, `* * * * *` lists 01:59 EDT (05:59Z) and then 02:00 EST (07:00Z): the UTC column jumps 61 minutes and the repeated 01:00 to 01:59 hour never appears. `30 1 * * *` is therefore listed once that night, at the first occurrence.

Single-firing is the sane outcome, but it is the browser's arithmetic rather than a promise about your scheduler. Daemons differ: Vixie-style cron skips a nonexistent time, some implementations fire a skipped job at the next valid minute, anacron catches up after downtime, and Kubernetes adds `startingDeadlineSeconds` plus a missed-run counter on top. If a job must land on one unambiguous instant, keep it out of the 01:00 to 03:00 local window, or pin the timezone where the scheduler reads it: `.spec.timeZone: Etc/UTC` on a CronJob, `CRON_TZ=UTC` in cronie, or a UTC runner such as GitHub Actions.

## The day-of-month and day-of-week rule

When both day fields constrain the schedule, Vixie cron ORs them, so `0 0 13 * 5` runs on the 13th of the month and on every Friday. The exact test is narrower than "neither field is a bare asterisk": cronie sets its star flag when the field's first character is `*`, so `*/2` counts as starred too, and this page follows that test. `0 0 */2 * 5` therefore requires both — odd-numbered days that are also Fridays, which from 22 December 2026 gives 25 December 2026, 1 January 2027 and 15 January 2027. Had the field been treated as restricted, the same expression would fire on every other day plus every Friday, roughly twice as often.

`?` is accepted in any field and read as `*`, which is what Kubernetes documents for `.spec.schedule`. Quartz is stricter: it refuses a schedule where both day fields are specified and expects one of them to be `?`. Moving an expression between a Quartz-driven system and a Vixie-style one is where that difference changes the schedule silently.

## Steps, ranges, and what is reported as invalid

A field is a comma-separated list, and empty items are skipped, so `1,,3` behaves like `1,3`. A step must be digits only and at least 1; `*/0` and `*/2x` are invalid, and when that empties the field the page names the field that has no valid values. A bare value followed by a step runs to the field's maximum, so `5/15` in the minute field is 5, 20, 35, 50 while `*/15` is 0, 15, 30, 45. A single value without a step still means just that value.

Ranges are where this page is more forgiving than a real daemon. `0-99` in the minute field is clamped to 0-59 here; cronie rejects the out-of-range endpoint outright with "bad minute", so an expression that previews cleanly can be refused by the server. A reversed range such as `5-2` expands to nothing and is reported, and so is a single out-of-range value like `99`. An unknown token inside an otherwise valid field is skipped silently: `0,abc` in the minute field is simply minute 0, which is the quietest way for a typo to survive.

Names are matched in full or by a prefix of at least three letters, case-insensitively, on either end of a range: `mon`, `monday`, `mon-fri`, `jan` and `jan-mar` all resolve. Two letters do not, which is deliberate — `tu` would be ambiguous. In the weekday field 0 and 7 are both Sunday and 7 is folded onto 0, matching cronie, so `5-7` is Friday, Saturday and Sunday.

## Macros, and the one that is not a time

| Macro | Expanded to |
|---|---|
| `@yearly`, `@annually` | `0 0 1 1 *` |
| `@monthly` | `0 0 1 * *` |
| `@weekly` | `0 0 * * 0` |
| `@daily`, `@midnight` | `0 0 * * *` |
| `@hourly` | `0 * * * *` |
| `@reboot` | shown as `0 0 0 1 1 *`, read as six fields |

A macro is recognised only when it is the whole expression. `@daily` works; a full crontab line such as `@daily /usr/bin/backup` does not, because the extra words push the field count past five and the first field then resolves to nothing. Kubernetes CronJob accepts the same macros except `@reboot`.

`@reboot` is the odd one because it contains no time: cronie sets a flag on the entry and runs it when the daemon starts, so there is no next occurrence to calculate. Rather than print nothing, the page substitutes midnight on 1 January each year — a placeholder that says "yearly date, not a boot trigger", and one that must never be pasted into a crontab in place of `@reboot`.

## Where the preview stops matching a real scheduler

Six-field input from Quartz, Spring or APScheduler is accepted so you can check the field expansion, but the leading seconds field is not honoured and a schedule like `0 30/15 * * * *` lists only times on the minute. Quartz's special characters — `L`, `W`, `#`, and the weekday numbering where 1 is Sunday — are not understood here; a field built from them resolves to no values and produces an error. Seven-field input with a trailing year is read as its first five fields, silently dropping the year.

Beyond syntax, the preview deliberately does not model what a scheduler does with a late or missed run: Kubernetes holds a quota of missed schedules, honours `startingDeadlineSeconds` and `concurrencyPolicy`, and treats `TZ` or `CRON_TZ` inside `.spec.schedule` as a validation error, while GitHub Actions schedules run in UTC from the default branch and can be delayed under load. The preview answers "when do these fields fire, in my browser's timezone", which is the part that can be answered statically. For the rest, convert the epochs a log hands you with the [Unix timestamp converter](/devops/tools/timestamp/), pull a cron job's output apart with the [log line parser](/devops/tools/log-parser/), generate the Deployment and Service that sit beside a CronJob with the [Kubernetes YAML generator](/devops/tools/k8s-generator/), and browse the rest of the [DevOps tools](/devops/).
