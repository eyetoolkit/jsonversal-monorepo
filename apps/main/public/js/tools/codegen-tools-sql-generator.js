(function () {
  const $ = id => document.getElementById(id);

  function escSql(s) {
    return String(s).replace(/'/g, "''");
  }

  function inferType(values, dialect) {
    let hasNum = false, hasFloat = false, hasStr = false, hasBool = false, allNull = true;
    for (const v of values) {
      if (v === null || v === undefined) continue;
      allNull = false;
      if (typeof v === 'number') { hasNum = true; if (!Number.isInteger(v)) hasFloat = true; }
      else if (typeof v === 'boolean') hasBool = true;
      else hasStr = true;
    }
    if (allNull) return dialect === 'postgres' ? 'TEXT' : 'TEXT';
    if (hasStr) return dialect === 'mysql' ? 'VARCHAR(255)' : 'TEXT';
    if (hasBool) return 'BOOLEAN';
    if (hasFloat) return dialect === 'sqlite' ? 'REAL' : 'DOUBLE';
    if (hasNum) return 'INTEGER';
    return 'TEXT';
  }

  function lit(v, dialect) {
    if (v === null || v === undefined) return 'NULL';
    if (typeof v === 'number') return String(v);
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (typeof v === 'object') return "'" + escSql(JSON.stringify(v)) + "'";
    return "'" + escSql(v) + "'";
  }

  function quoteId(name, dialect) {
    const c = dialect === 'mysql' ? '`' : '"';
    return c + String(name).replace(/[^a-zA-Z0-9_]/g, '_') + c;
  }

  $('gen').addEventListener('click', () => {
    const raw = $('input').value.trim();
    $('err-section').style.display = 'none';
    if (!raw) { showToast('Paste a JSON array first.'); return; }
    try {
      const data = JSON.parse(raw);
      if (!Array.isArray(data) || !data.length) throw new Error('Input must be a non-empty JSON array of objects.');
      const table = $('table').value.trim() || 'table';
      const dialect = $('dialect').value;
      const columns = [];
      for (const row of data) {
        if (row && typeof row === 'object' && !Array.isArray(row)) {
          for (const k of Object.keys(row)) {
            if (!columns.includes(k)) columns.push(k);
          }
        }
      }
      if (!columns.length) throw new Error('No object keys found.');

      const types = {};
      for (const col of columns) {
        types[col] = inferType(data.map(r => r && typeof r === 'object' ? r[col] : undefined), dialect);
      }

      const out = [];
      out.push(`CREATE TABLE ${quoteId(table, dialect)} (`);
      out.push(columns.map(c => `  ${quoteId(c, dialect)} ${types[c]}`).join(',\n'));
      out.push(');');
      out.push('');
      for (const row of data) {
        const vals = columns.map(c => {
          const v = row && typeof row === 'object' ? row[c] : undefined;
          return lit(v, dialect);
        });
        out.push(`INSERT INTO ${quoteId(table, dialect)} (${columns.map(c => quoteId(c, dialect)).join(', ')}) VALUES (${vals.join(', ')});`);
      }
      $('output').textContent = out.join('\n');
      $('meta').textContent = `${data.length} rows · ${columns.length} columns`;
      $('out-section').style.display = 'block';
    } catch (e) {
      $('err-out').textContent = e.message;
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
    }
  });

  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('output').textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(() => { $('copy').textContent = 'Copy'; }, 1200);
    } catch {}
  });
})();
