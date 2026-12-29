(function () {
  const $ = (id) => document.getElementById(id);

  const DOW_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  // Index 0 is a spacer, so indexOf('jan') === 1 and matches cron's 1-based months.
  const MONTH_NAMES = ['', 'jan', 'feb', 'mar', 'apr', 'may', 'jun',
                       'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  function fieldValue(token, names) {
    if (names) {
      const named = names.indexOf(token.toLowerCase());
      // names[0] === '' is the month spacer, never a real value.
      if (named !== -1 && names[named]) return named;
      // An unknown name used to resolve to -1, which passed the NaN guard
      // and silently became an unmatchable field value.
    }
    return /^-?\d+$/.test(token) ? parseInt(token, 10) : NaN;
  }

  function parseField(str, min, max, names, warnings, label) {
    const allowed = new Set();
    str.split(',').forEach(part => {
      let [range, step] = part.split('/');
      step = step ? parseInt(step, 10) : 1;
      if (!Number.isFinite(step) || step < 1) {
        warnings.push('invalid step in ' + label + ': "' + part + '"');
        return;
      }
      let start, end;
      if (range === '*') { start = min; end = max; }
      else if (range.includes('-')) {
        const [a, b] = range.split('-');
        start = fieldValue(a, names);
        end   = fieldValue(b, names);
      } else {
        start = end = fieldValue(range, names);
      }
      if (!Number.isFinite(start) || !Number.isFinite(end)) {
        warnings.push('unrecognised ' + label + ' value "' + part + '"');
        return;
      }
      if (start > end) {
        warnings.push('reversed range in ' + label + ': "' + part + '"');
        return;
      }
      for (let v = start; v <= end; v += step) allowed.add(v);
    });
    return allowed;
  }

  function parseCron(expr) {
    const warnings = [];
    const parts = expr.trim().split(/\s+/);
    if (parts.length < 5 || parts.length > 6) throw new Error('Need 5 or 6 fields');
    let secSet;
    let [f1, f2, f3, f4, f5, f6] = parts;
    if (parts.length === 6) { secSet = parseField(f1, 0, 59, null, warnings, 'seconds'); f1 = f2; f2 = f3; f3 = f4; f4 = f5; f5 = f6; }
    const minute = parseField(f1, 0, 59, null, warnings, 'minute');
    const hour   = parseField(f2, 0, 23, null, warnings, 'hour');
    const dom    = parseField(f3, 1, 31, null, warnings, 'day of month');
    const month  = parseField(f4, 1, 12, MONTH_NAMES, warnings, 'month');
    const dow    = parseField(f5, 0, 6, DOW_NAMES, warnings, 'day of week');
    // cron also spells Sunday as 7; JS getDay() never returns 7.
    if (dow.has(7)) { dow.delete(7); dow.add(0); }
    return { secSet, minute, hour, dom, month, dow, six: parts.length === 6, warnings };
  }

  function matchesFields(d, cron) {
    if (cron.six && cron.secSet && !cron.secSet.has(d.getSeconds())) return false;
    return cron.minute.has(d.getMinutes())
        && cron.hour.has(d.getHours())
        && cron.dom.has(d.getDate())
        && cron.month.has(d.getMonth() + 1)
        && cron.dow.has(d.getDay());
  }

  function impossible(cron) {
    const checks = [
      [cron.minute, 0, 59], [cron.hour, 0, 23], [cron.dom, 1, 31],
      [cron.month, 1, 12], [cron.dow, 0, 6]
    ];
    if (cron.six && cron.secSet) checks.push([cron.secSet, 0, 59]);
    // An empty set, or one whose values are all outside the legal range, can
    // never match. Bail out before walking ~5 million minutes for nothing.
    return checks.some(([set, min, max]) => {
      if (!set.size) return true;
      for (const v of set) if (v >= min && v <= max) return false;
      return true;
    });
  }

  function nextRuns(cron, n = 10) {
    const runs = [];
    if (impossible(cron)) return runs;
    const cursor = new Date();
    cursor.setMilliseconds(0);
    if (cron.six) { cursor.setSeconds(cursor.getSeconds() + 1); }
    else { cursor.setSeconds(0); cursor.setMinutes(cursor.getMinutes() + 1); }

    let safety = 0;
    while (runs.length < n && safety++ < 60 * 24 * 365 * 10) {
      if (matchesFields(cursor, cron)) runs.push(new Date(cursor));
      if (cron.six) { cursor.setSeconds(cursor.getSeconds() + 1); }
      else { cursor.setMinutes(cursor.getMinutes() + 1); }
    }
    return runs;
  }

  const NO_RUNS_HINT = 'No upcoming runs.\n\nOne or more fields cannot match any real date. Check day-of-month (1-31), month (1-12 or jan-dec), day-of-week (0-6, 7, or sun-sat) and - in 6-field mode - the seconds field.';

  function gen() {
    const expr = $('expr').value;
    try {
      const cron = parseCron(expr);
      const parts = expr.trim().split(/\s+/);
      const descParts = ['minute', 'hour', 'dom', 'month', 'dow'];
      let desc = 'Fields:\n';
      for (let i = 0; i < descParts.length; i++) desc += '  ' + descParts[i] + ': ' + (cron.six ? parts[i+1] : parts[i]) + '\n';
      const notes = cron.warnings.length ? '\nNote: ' + cron.warnings.join('; ') + '.' : '';
      $('readable').textContent = desc + '\nNext run preview below.' + notes;
      const runs = nextRuns(cron, 10);
      $('next').textContent = runs.length ? runs.map(d => d.toLocaleString()).join('\n') : NO_RUNS_HINT;
    } catch (e) {
      $('readable').textContent = 'Parse error: ' + e.message;
      $('next').textContent = '—';
    }
  }

  $('parse').addEventListener('click', gen);
  $('expr').addEventListener('input', gen);
  $('sample').addEventListener('click', () => { $('expr').value = '0 9 * * 1-5'; gen(); });

  gen();
})();
