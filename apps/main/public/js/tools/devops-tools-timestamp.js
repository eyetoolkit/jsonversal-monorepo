(function () {
  const $ = id => document.getElementById(id);

  function fmt(d) {
    return {
      local: d.toLocaleString(),
      utc: d.toISOString().replace('T', ' ').replace('.000Z', ' UTC'),
      iso: d.toISOString(),
      rfc: d.toUTCString()
    };
  }

  function parseTs(val) {
    const n = parseInt(val);
    if (isNaN(n)) return null;
    const ms = String(val).length > 10 ? n : n * 1000;
    return new Date(ms);
  }

  function renderTs() {
    const val = $('tsInput').value.trim();
    if (!val) { $('tsOut').textContent = ''; return; }
    const d = parseTs(val);
    if (!d || isNaN(d.getTime())) { $('tsOut').innerHTML = '<span style="color:var(--danger)">Not a valid timestamp</span>'; return; }
    const f = fmt(d);
    $('tsOut').innerHTML = `
      <div><strong>Local:</strong> ${f.local}</div>
      <div><strong>UTC:</strong> ${f.utc}</div>
      <div><strong>ISO 8601:</strong> ${f.iso}</div>
      <div><strong>RFC 2822:</strong> ${f.rfc}</div>
      <div class="row" style="margin-top:6px;"><span class="text-muted">Day of week:</span> ${d.toLocaleDateString(undefined,{weekday:'long'})} · <span class="text-muted">Year day:</span> ${Math.floor((d - new Date(d.getFullYear(),0,0))/86400000)}</div>
    `;
  }

  function renderDate() {
    const val = $('dateInput').value;
    if (!val) { $('dateOut').textContent = ''; return; }
    const d = new Date(val);
    if (isNaN(d.getTime())) { $('dateOut').innerHTML = '<span style="color:var(--danger)">Invalid date</span>'; return; }
    $('dateOut').innerHTML = `
      <div>Second: <code>${Math.floor(d.getTime()/1000)}</code></div>
      <div>Millisecond: <code>${d.getTime()}</code></div>
    `;
  }

  function populatePresets() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const utcMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const tomorrow = new Date(today.getTime() + 86400000);
    const nextMon = new Date(today);
    nextMon.setDate(today.getDate() + ((8 - today.getDay()) % 7 || 7));
    nextMon.setHours(0,0,0,0);

    $('t-today').textContent = Math.floor(today.getTime()/1000);
    $('t-todayUTC').textContent = Math.floor(utcMidnight.getTime()/1000);
    $('t-tomorrow').textContent = Math.floor(tomorrow.getTime()/1000);
    $('t-nextMon').textContent = Math.floor(nextMon.getTime()/1000);

    document.querySelectorAll('#tsOut code, #t-today, #t-todayUTC, #t-tomorrow, #t-nextMon').forEach(c => {
      c.addEventListener('click', () => {
        $('tsInput').value = c.textContent; renderTs();
      });
    });
  }

  $('tsInput').addEventListener('input', renderTs);
  $('dateInput').addEventListener('input', renderDate);
  $('nowSec').addEventListener('click', () => { $('tsInput').value = Math.floor(Date.now()/1000); renderTs(); });
  $('nowMs').addEventListener('click', () => { $('tsInput').value = Date.now(); renderTs(); });
  populatePresets();
  $('dateInput').value = new Date().toISOString().slice(0,16);
  renderDate();
})();
