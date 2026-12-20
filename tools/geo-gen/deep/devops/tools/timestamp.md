## How the unit is detected on this page

There is no marker in a bare integer that says whether it is seconds or milliseconds, so this converter uses digit count: a value of ten digits or fewer is read as seconds, anything longer as milliseconds. The rule is arithmetic rather than lucky — it stays unambiguous until the year 2286:

| Input | Digits | Read as | Result (UTC) |
|---|---|---|---|
| `0` | 1 | seconds | 1970-01-01T00:00:00Z |
| `1000000000` | 10 | seconds | 2001-09-09T01:46:40Z |
| `1700000000` | 10 | seconds | 2023-11-14T22:13:20Z |
| `2147483647` | 10 | seconds | 2038-01-19T03:14:07Z |
| `4102444800` | 10 | seconds | 2100-01-01T00:00:00Z |
| `9999999999` | 10 | seconds | 2286-11-20T17:46:39Z |
| `1700000000000` | 13 | milliseconds | 2023-11-14T22:13:20Z |
| `10000000000` | 11 | milliseconds | 1970-04-26T17:46:40Z |

Ten digits of seconds covers 1970 through 2286, and milliseconds have needed eleven digits since April 1970. The overlap zone does not exist: the smallest eleven-digit number as seconds would be 2286-11-20, while as milliseconds it is 1970-04-26. In 2286 the rule starts misreading seconds as milliseconds; values with leading zeros, spaces or separators pasted from logs deserve a manual check, since `parseInt` stops at the first non-digit.

## The epoch, leap seconds and 2038

Unix time counts seconds since 1970-01-01T00:00:00Z, ignoring leap seconds: every day is assumed to be exactly 86,400 seconds long. That is why POSIX time and atomic time (TAI) differ by a growing offset — as of 2017, TAI is 37 seconds ahead of UTC and Unix time tracks the UTC label rather than the physical count. For scheduling and billing this is fine; for astronomy and some precision instruments it is not, and those systems use TAI or GPS time directly.

Two numeric limits come up constantly when timestamps are stored in fixed-width integers. The signed 32-bit maximum, 2,147,483,647, is 2038-01-19T03:14:07Z — the "Y2038" problem, still relevant for embedded systems and older database columns. The unsigned 32-bit maximum, 4,294,967,295, is 2106-02-07T06:28:15Z, which is why some protocols that "fixed" the 2038 issue by switching to unsigned simply moved the deadline. 64-bit Unix time will not overflow for about 292 billion years, so use 64-bit storage wherever it matters. In JavaScript, `Date` values are already milliseconds as IEEE-754 doubles and remain precise until about the year 275,760.

## Converting by hand or in a shell

For quick checks without a browser, `date` accepts an epoch directly. GNU date (Linux, WSL) takes `-d @`; BSD/macOS date takes `-r`:

```bash
date -u -d @1700000000 '+%Y-%m-%dT%H:%M:%SZ'   # GNU: 2023-11-14T22:13:20Z
date -u -r 1700000000 '+%Y-%m-%dT%H:%M:%SZ'    # macOS
python3 -c 'import datetime; print(datetime.datetime.fromtimestamp(1700000000, datetime.UTC))'
```

In SQL, store UTC and convert at the edges: PostgreSQL `timestamptz` stores UTC internally and renders in the session time zone, while a naive `timestamp` column has no zone and is the standard source of off-by-hours bugs. MySQL `TIMESTAMP` is limited to the 1970–2038 range and converts with the session zone, whereas `DATETIME` stores what you give it. In JavaScript, `new Date(1700000000)` is wrong — it is milliseconds — and `getMonth()` is zero-based, so December is `11`. Python's `datetime.fromtimestamp()` without `tz=` uses the server's local zone, which is why the explicit `datetime.UTC` in the one-liner above matters.
