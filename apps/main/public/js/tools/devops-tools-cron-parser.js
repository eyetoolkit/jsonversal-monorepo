(function () {
  const $ = id => document.getElementById(id);
  let hasSeconds = false;

  const PRESETS = {
    '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *',
    '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *',
    '@hourly': '0 * * * *', '@reboot': '0 0 0 1 1 *'
  };

  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

  // Resolves one range endpoint: a number, a full name, or a name prefix of at
  // least three characters (`mon`, `fri`). Returns null when it is neither.
  function toNum(tok, namesLower, min) {
    const t = String(tok == null ? '' : tok).trim();
    if (!t) return null;
    if (namesLower) {
      const lower = t.toLowerCase();
      let idx = namesLower.findIndex(n => n === lower);
      if (idx < 0 && lower.length >= 3) idx = namesLower.findIndex(n => n.startsWith(lower));
      if (idx >= 0) return idx + (min === 0 ? 0 : 1);
    }
    const n = parseInt(t, 10);
    return isNaN(n) ? null : n;
  }

  function expandField(token, min, max, names) {
    const namesLower = names ? names.map(n => n.toLowerCase()) : null;
    const result = new Set();
    for (const part of String(token == null ? '' : token).split(',')) {
      let p = part.trim();
      if (!p) continue;
      let step = 1;
      if (p.includes('/')) {
        const slash = p.indexOf('/');
        const rawStep = p.slice(slash + 1).trim();
        const s = parseInt(rawStep, 10);
        // `*/0`, `*/abc` and `*/2x` used to fall back to step 1, which silently
        // turned them into "every value". Treat the whole token as invalid.
        if (!/^\d+$/.test(rawStep) || s < 1) return [];
        step = s;
        p = p.slice(0, slash).trim();
      }
      let lo, hi;
      if (p === '*' || p === '?') {
        lo = min; hi = max;
      } else if (p.includes('-')) {
        const dash = p.indexOf('-');
        lo = toNum(p.slice(0, dash), namesLower, min);
        hi = toNum(p.slice(dash + 1), namesLower, min);
      } else {
        lo = toNum(p, namesLower, min);
        // A bare value with a step reads as start-to-max (`0/15` = `0-59/15`).
        hi = step > 1 ? max : lo;
      }
      if (lo === null || hi === null) continue;
      for (let i = lo; i <= hi; i += step) {
        if (i >= min && i <= max) result.add(i);
      }
    }
    return Array.from(result).sort((a,b) => a-b);
  }

  function parseCron(expr) {
    let fields = expr.trim().split(/\s+/);
    if (fields.length === 1 && PRESETS[fields[0]]) fields = PRESETS[fields[0]].split(/\s+/);
    if (fields.length < 5) return { error: 'Need at least 5 fields (min hour dom month dow).' };

    let seconds = [], minutes, hours, dom, month, dow;
    let offset = 0;

    // hasSeconds is per-parse state: without the reset a 5-field expression kept
    // the "(6-field with seconds)" label after one 6-field parse.
    hasSeconds = fields.length === 6;
    if (hasSeconds) { seconds = expandField(fields[0], 0, 59); offset = 1; }
    minutes = expandField(fields[offset], 0, 59);
    hours = expandField(fields[offset+1], 0, 23);
    dom = expandField(fields[offset+2], 1, 31);
    month = expandField(fields[offset+3], 1, 12, MONTHS);
    // Vixie cron accepts 7 as a second spelling of Sunday; fold it onto 0.
    dow = Array.from(new Set(expandField(fields[offset+4], 0, 7, DAYS).map(d => (d === 7 ? 0 : d)))).sort((a, b) => a - b);

    // A field that expands to nothing would silently never fire; report it
    // instead of showing an empty schedule.
    if (minutes.length === 0) return { error: 'The minute field has no valid values (expected 0-59).' };
    if (hours.length === 0) return { error: 'The hour field has no valid values (expected 0-23).' };
    if (dom.length === 0) return { error: 'The day-of-month field has no valid values (expected 1-31).' };
    if (month.length === 0) return { error: 'The month field has no valid values (1-12, or a month name such as jan).' };
    if (dow.length === 0) return { error: 'The day-of-week field has no valid values (0-7, 0 or 7 = Sunday, or a weekday name such as mon).' };

    // Vixie cron: when both day-of-month and day-of-week are restricted the
    // two are ORed, so `0 0 13 * 5` runs on the 13th *or* on any Friday.
    // A field is "starred" — and therefore unrestricted — when it begins with
    // `*`, so `*/2` counts as starred too (Vixie's DOM_STAR/DOW_STAR test).
    // `?` is the Quartz spelling of "no specific value"; treat it as `*`.
    const domRaw = String(fields[offset+2] || '').trim();
    const dowRaw = String(fields[offset+4] || '').trim();
    const starred = (f) => f.startsWith('*') || f === '?';
    const domRestricted = !starred(domRaw);
    const dowRestricted = !starred(dowRaw);

    return { seconds, minutes, hours, dom, month, dow, hasSeconds, domRestricted, dowRestricted };
  }

  function explain(parsed) {
    if (parsed.error) return parsed.error;
    const { minutes, hours, dom, month, dow, hasSeconds, domRestricted, dowRestricted } = parsed;
    let parts = [];

    function describe(arr) {
      if (arr.length === 1) return `${arr[0]}`;
      if (arr.length <= 40) return arr.join(', ');
      // ranges
      let ranges = []; let start = arr[0], prev = arr[0];
      for (let i = 1; i < arr.length; i++) {
        if (arr[i] === prev + 1) prev = arr[i];
        else { ranges.push(start === prev ? String(start) : `${start}-${prev}`); start = prev = arr[i]; }
      }
      ranges.push(start === prev ? String(start) : `${start}-${prev}`);
      return ranges.join(', ');
    }

    // hour + minute. Each full range is handled explicitly: a full field used to
    // come back from describe() as null and print "At minute null of hour 9".
    if (hours.length === 24) {
      parts.push(minutes.length === 60 ? 'Every minute' : `At minute ${describe(minutes)} of every hour`);
    } else if (minutes.length === 60) {
      parts.push(`Every minute of hour ${describe(hours)}`);
    } else if (hours.length === 1 && minutes.length === 1) {
      parts.push(`At ${hours[0].toString().padStart(2,'0')}:${minutes[0].toString().padStart(2,'0')}`);
    } else {
      parts.push(`At minute ${describe(minutes)} of hour ${describe(hours)}`);
    }

    // Day-of-month and day-of-week: AND when only one is restricted, OR when
    // both are (standard Vixie cron). A field that spells out its whole range
    // (`1-31`, `0-6`, `0-7`) adds no phrase — previously it crashed describe()
    // and, with it, the Parse click handler.
    let domPhrase = '', dowPhrase = '';
    if (domRestricted && dom.length < 31) domPhrase = dom.length === 1 ? `on day ${dom[0]}` : `on days ${describe(dom)}`;
    if (dowRestricted && dow.length < 7) dowPhrase = `on ${describe(dow).split(',').map(d => DAYS[parseInt(d, 10)] || d).join(', ')}`;
    if (domPhrase && dowPhrase) parts.push(`${domPhrase} or ${dowPhrase}`);
    else if (domPhrase) parts.push(domPhrase);
    else if (dowPhrase) parts.push(dowPhrase);

    if (month.length === 12) { /* any */ }
    else if (month.length === 1) parts.push(`in ${MONTHS[month[0]-1]}`);
    else parts.push(`in ${describe(month).split(',').map(m=>MONTHS[parseInt(m,10)-1]||m).join(', ')}`);

    if (hasSeconds) parts.unshift('(6-field with seconds)');

    return parts.join(', ') + '.';
  }

  // Day matching follows Vixie cron: if both day-of-month and day-of-week are
  // restricted the job runs when EITHER matches; if either field is starred the
  // two must both match (the starred one always does).
  function dayMatches(parsed, d) {
    const domOk = parsed.dom.includes(d.getDate());
    const dowOk = parsed.dow.includes(d.getDay());
    if (parsed.domRestricted && parsed.dowRestricted) return domOk || dowOk;
    return domOk && dowOk;
  }

  function nextRuns(parsed, count = 10) {
    const runs = [];
    let d = new Date(); d.setSeconds(0, 0);
    // One minute at a time for ~416 days. Anything rarer (29 February, an annual
    // job more than a year out) yields an empty list, which the caller reports
    // together with the window that was actually scanned.
    const max = 600000;
    for (let i = 0; runs.length < count && i < max; i++) {
      d.setMinutes(d.getMinutes() + 1);
      if (!parsed.month.includes(d.getMonth() + 1)) continue;
      if (!dayMatches(parsed, d)) continue;
      if (!parsed.hours.includes(d.getHours())) continue;
      if (!parsed.minutes.includes(d.getMinutes())) continue;
      runs.push(new Date(d));
    }
    return runs;
  }

  function run() {
    const parsed = parseCron($('expr').value);
    if (parsed.error) {
      $('explain').innerHTML = `<span class="err">${parsed.error}</span>`;
      $('nextRuns').innerHTML = '';
      return;
    }
    $('explain').textContent = explain(parsed);
    const runs = nextRuns(parsed, 10);
    if (runs.length === 0) { $('nextRuns').textContent = 'No runs found within the next 600,000 minutes (about 416 days)  — the schedule may be rarer than that (29 February, for example), or it may never match.'; return; }
    $('nextRuns').innerHTML = runs.map(r =>
      `<div>${r.toLocaleString()}</div><div class="text-dim" style="text-align:right;">${r.toISOString()}</div>`
    ).join('');
  }

  $('parse').addEventListener('click', run);
  $('expr').addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  $('secondsBtn').addEventListener('click', () => {
    const v = $('expr').value.trim();
    const f = v.split(/\s+/).filter(Boolean);
    if (f.length === 5) $('expr').value = '0 ' + v;
    else if (f.length === 6) $('expr').value = f.slice(1).join(' ');
    run();
  });
  run();
})();
