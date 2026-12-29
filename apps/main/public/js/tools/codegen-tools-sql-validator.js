(function () {
  const $ = id => document.getElementById(id);

  // Simple SQL tokenizer/validator for common cases
  // For a full validator, integrate sql.js or terse - keeping it client-side

  const KEYWORDS = new Set([
    'SELECT','FROM','WHERE','INSERT','INTO','VALUES','UPDATE','SET','DELETE',
    'CREATE','TABLE','ALTER','DROP','INDEX','VIEW','JOIN','LEFT','RIGHT','INNER','OUTER','ON',
    'AND','OR','NOT','IN','IS','NULL','LIKE','BETWEEN','EXISTS','CASE','WHEN','THEN','ELSE','END',
    'ORDER','BY','GROUP','HAVING','LIMIT','OFFSET','UNION','ALL','DISTINCT','AS','ASC','DESC',
    'PRIMARY','KEY','FOREIGN','REFERENCES','UNIQUE','CHECK','DEFAULT','AUTO_INCREMENT','SERIAL',
    'INTEGER','INT','VARCHAR','TEXT','BOOLEAN','FLOAT','DOUBLE','DECIMAL','DATE','TIMESTAMP',
    'DATETIME','BLOB','JSON','CONSTRAINT','IF','REPLACE','TRUNCATE','GRANT','REVOKE'
  ]);

  // Each entry is a word the dialect genuinely does not accept as-is.
  // NOW()/GETDATE() are deliberately absent: both are valid in MySQL and SQL Server,
  // so flagging them would be a false positive.
  const DIALECT_QUIRKS = {
    mysql: {
      bad: ['SERIAL', 'RETURNING', '::', 'CURRENT_SCHEMA'],
      note: 'MySQL uses AUTO_INCREMENT, backtick identifiers, and LIMIT without OFFSET in older versions.'
    },
    postgres: {
      bad: ['AUTO_INCREMENT'],
      note: 'PostgreSQL uses SERIAL, RETURNING, and dollar-quoted strings. Use LIMIT ... OFFSET for pagination.'
    },
    sqlite: {
      bad: ['RETURNING'],
      note: 'SQLite gained RETURNING in 3.35 and has limited ALTER TABLE support.'
    },
    sqlserver: {
      bad: ['LIMIT', 'SERIAL'],
      note: 'SQL Server uses TOP(n) instead of LIMIT, square-bracket [] identifiers, and nvarchar strings.'
    }
  };

  function tokenize(sql) {
    const tokens = [];
    let i = 0;
    while (i < sql.length) {
      let c = sql[i];
      // Skip whitespace
      if (/\s/.test(c)) { i++; continue; }
      // String
      if (c === "'" || c === '"') {
        const q = c;
        let s = q;
        i++;
        while (i < sql.length) {
          if (sql[i] === q && sql[i-1] !== '\\') { s += q; i++; break; }
          s += sql[i++];
        }
        tokens.push({ type: 'string', value: s });
        continue;
      }
      // Comment
      if (c === '-' && sql[i+1] === '-') {
        let s = '';
        while (i < sql.length && sql[i] !== '\n') s += sql[i++];
        tokens.push({ type: 'comment', value: s });
        continue;
      }
      // Number
      if (/[0-9]/.test(c)) {
        let s = '';
        while (i < sql.length && /[0-9.]/.test(sql[i])) s += sql[i++];
        tokens.push({ type: 'number', value: s });
        continue;
      }
      // Word / keyword
      if (/[a-zA-Z_]/.test(c)) {
        let s = '';
        while (i < sql.length && /[a-zA-Z0-9_]/.test(sql[i])) s += sql[i++];
        tokens.push({ type: 'word', value: s, upper: s.toUpperCase() });
        continue;
      }
      // Symbol
      tokens.push({ type: 'symbol', value: c });
      i++;
    }
    return tokens;
  }

  function validate(sql, dialect) {
    const errors = [];
    const tokens = tokenize(sql);
    if (tokens.length === 0) {
      errors.push({ msg: 'Empty SQL statement.', line: 1, col: 1 });
      return errors;
    }

    // Check for obvious issues
    let parenDepth = 0;
    let inString = false;
    let stringChar = '';
    let line = 1, col = 0;
    let lastWord = null;

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type === 'string') {
        inString = false;
        continue;
      }
      if (t.type === 'comment') { lastWord = null; continue; }

      if (t.type === 'symbol') {
        if (t.value === '(') parenDepth++;
        if (t.value === ')') parenDepth--;
        if (parenDepth < 0) {
          errors.push({ msg: 'Unexpected closing parenthesis ) without matching (.', line, col });
          parenDepth = 0;
        }
        lastWord = null;
      }

      if (t.type === 'word') {
        const u = t.upper;
        const isKw = KEYWORDS.has(u);
        lastWord = t;

        // Check dialect quirks
        // Compare against this token only. A substring search over the whole
        // statement would also fire on words inside comments and string
        // literals, and would report the same quirk once per keyword occurrence.
        const quirks = DIALECT_QUIRKS[dialect] || {};
        for (const bad of (quirks.bad || [])) {
          if (u === bad.toUpperCase()) {
            errors.push({ msg: `Syntax not supported in ${dialect}: "${bad}"`, line, col });
            break;
          }
        }

        // Missing SELECT keyword before columns
        if (u === 'WHERE' && !tokens.slice(0,i).some(tk => tk.type === 'word' && tk.upper === 'SELECT')) {
          errors.push({ msg: 'WHERE without SELECT  — statement must start with SELECT, INSERT, UPDATE, or DELETE.', line, col });
        }
        if (u === 'GROUP' && !tokens.slice(0,i).some(tk => tk.type === 'word' && tk.upper === 'SELECT')) {
          errors.push({ msg: 'GROUP BY without SELECT.', line, col });
        }
        if (u === 'ORDER' && !tokens.slice(0,i).some(tk => tk.type === 'word' && tk.upper === 'SELECT')) {
          errors.push({ msg: 'ORDER BY without SELECT.', line, col });
        }

        // PostgreSQL cast operator: outside of quotes it only appears as ::
        if (dialect === 'postgres' && u === 'COLON' && tokens[i + 1] && tokens[i + 1].value === ':') {
          errors.push({ msg: ':: cast syntax requires PostgreSQL; MySQL and SQL Server use CAST().', line, col });
        }
      }

      // Track line/col
      if (t.value && t.value.includes('\n')) {
        line++;
        col = 0;
      } else {
        col += t.value ? t.value.length : 1;
      }
    }

    if (parenDepth > 0) {
      errors.push({ msg: `Unclosed parenthesis  — ${parenDepth} opening parenthesis(es) not closed.`, line, col });
    }

    // Basic structural checks
    const firstKw = tokens.find(t => t.type === 'word' && KEYWORDS.has(t.upper));
    if (!firstKw) {
      errors.push({ msg: 'Statement must start with SELECT, INSERT, UPDATE, DELETE, CREATE, or ALTER.', line, col });
    }

    return errors;
  }

  function format(sql) {
    const kw = ['SELECT','FROM','WHERE','AND','OR','JOIN','LEFT JOIN','RIGHT JOIN','INNER JOIN','OUTER JOIN','ORDER BY','GROUP BY','HAVING','LIMIT','OFFSET','INSERT INTO','VALUES','UPDATE','SET','DELETE','CREATE TABLE','ALTER TABLE','DROP TABLE','UNION','ON'];
    let result = sql.trim();
    // Uppercase keywords
    for (const k of kw) {
      const re = new RegExp('\\b' + k + '\\b', 'gi');
      result = result.replace(re, k);
    }
    // Newlines before major keywords
    const breakBefore = ['SELECT','FROM','WHERE','AND','OR','ORDER BY','GROUP BY','HAVING','LIMIT','INSERT INTO','VALUES','UPDATE','SET','DELETE','JOIN','LEFT JOIN','RIGHT JOIN','INNER JOIN','UNION'];
    for (const k of breakBefore) {
      result = result.replace(new RegExp('\\s+' + k + '\\b', 'gi'), '\n' + k);
    }
    return result.split('\n').map(l => l.trim()).filter(l => l).join('\n');
  }

  $('validate-btn').addEventListener('click', () => {
    const sql = $('sql-input').value.trim();
    if (!sql) { showToast('Paste some SQL first.'); return; }
    const dialect = $('dialect').value;
    const errors = validate(sql, dialect);
    $('ok-section').style.display = 'none';
    $('err-section').style.display = 'none';
    $('fmt-section').style.display = 'none';

    if (errors.length === 0) {
      $('ok-msg').textContent = `Valid ${dialect} SQL  — no syntax errors found.`;
      $('ok-section').style.display = 'block';
    } else {
      const lines = errors.map(e => `• Line ${e.line}: ${e.msg}`).join('\n');
      $('err-out').textContent = lines;
      const quirks = DIALECT_QUIRKS[dialect];
      $('err-advice').textContent = quirks ? quirks.note : '';
      $('err-section').style.display = 'block';
    }
  });

  $('format-btn').addEventListener('click', () => {
    const sql = $('sql-input').value.trim();
    if (!sql) { showToast('Paste some SQL first.'); return; }
    $('fmt-out').textContent = format(sql);
    $('fmt-section').style.display = 'block';
    $('ok-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });

  $('clear-btn').addEventListener('click', () => {
    $('sql-input').value = '';
    ['ok-section','err-section','fmt-section'].forEach(id => {
      $(id).style.display = 'none';
    });
  });
})();
