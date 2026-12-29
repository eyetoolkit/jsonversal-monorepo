(function () {
  const $ = id => document.getElementById(id);

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Inline rendering: escape first, then apply constructs in a safe order.
  function inline(text) {
    let s = escapeHtml(text);
    const codes = [];
    s = s.replace(/`([^`\n]+)`/g, (m, c) => {
      codes.push('<code>' + c + '</code>');
      return '\u0000' + (codes.length - 1) + '\u0000';
    });
    s = s.replace(/(\*\*\*|___)(?=\S)([\s\S]*?\S)\1/g, '<strong><em>$2</em></strong>');
    s = s.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, '<strong>$2</strong>');
    s = s.replace(/(^|[^*\w])(\*|_)(?=\S)([\s\S]*?\S)\2(?=[^*\w]|$)/g, '$1<em>$3</em>');
    s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+[^)]*)?\)/g, '<img src="$2" alt="$1" loading="lazy" />');
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+[^)]*)?\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[+i]);
    return s;
  }

  function splitCells(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|')) s = s.slice(0, -1);
    return s.split('|').map(c => c.trim());
  }
  function isSepRow(cells) {
    return cells.length >= 2 && cells.every(c => /^:?-+:?$/.test(c));
  }
  function renderTable(header, rows) {
    let h = '<table><thead><tr>';
    for (const c of header) h += '<th>' + inline(c) + '</th>';
    h += '</tr></thead><tbody>';
    for (const r of rows) {
      h += '<tr>';
      for (let k = 0; k < header.length; k++) h += '<td>' + inline(r[k] || '') + '</td>';
      h += '</tr>';
    }
    return h + '</tbody></table>';
  }

  function renderList(items) {
    let pos = 0;
    function walk(baseLevel) {
      let h = '';
      while (pos < items.length && items[pos].level >= baseLevel) {
        const level = items[pos].level;
        const isOl = items[pos].ordered;
        let inner = '';
        while (pos < items.length && items[pos].level === level) {
          const it = items[pos];
          pos++;
          let child = '';
          if (pos < items.length && items[pos].level > level) {
            child = walk(items[pos].level);
          }
          const body = it.done !== undefined
            ? '<label class="task"><input type="checkbox" disabled' + (it.done ? ' checked' : '') + '> ' + inline(it.content) + '</label>'
            : inline(it.content);
          inner += '<li>' + body + (child || '') + '</li>';
        }
        h += '<' + (isOl ? 'ol' : 'ul') + '>' + inner + '</' + (isOl ? 'ol' : 'ul') + '>';
      }
      return h;
    }
    return walk(items.length ? items[0].level : 0);
  }

  function renderMarkdown(src) {
    const lines = src.replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    let inCode = false, codeLang = '', codeLines = [];
    let para = [];
    const flushPara = () => {
      if (para.length) {
        out.push('<p>' + para.map(l => inline(l)).join(' ') + '</p>');
        para = [];
      }
    };
    const closeCode = () => {
      if (inCode) {
        out.push('<pre><code' + (codeLang ? ' class="lang-' + codeLang + '"' : '') + '>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
        inCode = false; codeLang = ''; codeLines = [];
      }
    };

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed === '') { flushPara(); i++; continue; }

      const fence = trimmed.match(/^```([^\s`]*)\s*$/);
      if (fence) {
        flushPara();
        if (inCode) closeCode(); else { inCode = true; codeLang = fence[1]; codeLines = []; }
        i++;
        continue;
      }
      if (inCode) { codeLines.push(line); i++; continue; }

      const h = trimmed.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        flushPara();
        const lvl = h[1].length;
        out.push('<h' + lvl + '>' + inline(h[2]) + '</h' + lvl + '>');
        i++;
        continue;
      }

      if (/^(\s*([-*_])\s*){3,}$/.test(line)) {
        flushPara();
        out.push('<hr>');
        i++;
        continue;
      }

      if (splitCells(line).length >= 2 && isSepRow(splitCells(lines[i + 1] || ''))) {
        flushPara();
        const header = splitCells(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() !== '' && lines[i].includes('|')) {
          rows.push(splitCells(lines[i]));
          i++;
        }
        out.push(renderTable(header, rows));
        continue;
      }

      if (trimmed.startsWith('>')) {
        flushPara();
        const q = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          q.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        out.push('<blockquote><p>' + q.map(l => inline(l)).join(' ') + '</p></blockquote>');
        continue;
      }

      const um = trimmed.match(/^(\s*)[-*+]\s+(.*)$/);
      const om = trimmed.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
      if (um || om) {
        flushPara();
        const items = [];
        while (i < lines.length && lines[i].trim() !== '') {
          const t = lines[i].trim();
          const u = t.match(/^(\s*)[-*+]\s+(.*)$/);
          const o = t.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
          if (!u && !o) break;
          const level = Math.floor((u ? u[1] : o[1]).length / 2);
          const content = o ? o[3] : u[2];
          const task = content.match(/^\[([ xX])\]\s+(.*)$/);
          items.push(task
            ? { level, ordered: !!o, content: task[2], done: task[1].toLowerCase() === 'x' }
            : { level, ordered: !!o, content });
          i++;
        }
        out.push(renderList(items));
        continue;
      }

      para.push(line);
      i++;
    }
    flushPara();
    closeCode();
    return out.join('\n');
  }

  function render() {
    const src = $('input').value;
    $('preview').innerHTML = renderMarkdown(src);
    const trimmed = src.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    $('counts').textContent = words + ' words · ' + src.length + ' chars';
  }

  let timer = null;
  $('input').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(render, 150);
  });

  function flash(btn) {
    const original = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = original; }, 1200);
  }

  $('copy-html').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('preview').innerHTML);
      flash($('copy-html'));
    } catch {}
  });

  $('sample').addEventListener('click', () => {
    $('input').value = [
      '# Welcome to the Markdown Preview',
      '',
      'This editor renders a **CommonMark-style subset** with _live_ preview and ~~strikethrough~~.',
      '',
      '## Features',
      '',
      '- Unordered lists and **nested** items',
      '  - Sub item one',
      '  - Sub item two',
      '- [x] Task lists render as checkboxes',
      '- [ ] A task not yet done',
      '',
      '1. Ordered lists work too',
      '2. Number two',
      '3. Number three',
      '',
      '> A blockquote with `inline code` inside it.',
      '',
      '```js',
      'function greet(name) {',
      '  return "Hello, " + name;',
      '}',
      '```',
      '',
      '| Column A | Column B |',
      '| --- | --- |',
      '| one | two |',
      '| three | four |',
      '',
      'Inline: **bold**, *italic*, `code`, [links](https://jsonversal.com/), and images ![placeholder](https://placehold.co/320x80).',
      '',
      '---',
      '',
      '## HTML is escaped',
      '',
      '<scr' + 'ipt>alert(1)</scr' + 'ipt> is shown as plain text, never executed.',
      '',
      '#### Deep heading',
      '',
      'Trailing paragraph with a soft line break',
      'continuing on the next line.',
    ].join('\n');
    render();
  });

  $('clear').addEventListener('click', () => {
    $('input').value = '';
    $('preview').innerHTML = '';
    $('counts').textContent = '';
  });

  render();
})();
