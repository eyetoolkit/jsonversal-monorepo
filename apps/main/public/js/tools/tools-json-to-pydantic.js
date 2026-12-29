(function () {
  function capitalize(s) {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  const KEYWORDS = new Set(['class', 'def', 'import', 'from', 'return', 'pass', 'None', 'True', 'False', 'and', 'or', 'not', 'if', 'else', 'elif', 'for', 'while', 'in', 'is', 'lambda', 'global', 'nonlocal', 'try', 'except', 'finally', 'raise', 'with', 'as', 'assert', 'break', 'continue', 'del', 'yield', 'async', 'await', 'match', 'case']);

  // Pydantic v2 refuses these as field names or as conflicts with BaseModel
  // methods; a trailing underscore keeps the class importable, and the
  // original key is preserved through Field(alias="...").
  const RESERVED = new Set(['model_config', 'model_dump', 'model_dump_json', 'model_validate', 'model_validate_json', 'model_validate_strings']);

  function pyName(s) {
    let n = s.replace(/[^a-zA-Z0-9_]/g, '_');
    // Pydantic v2 treats names with leading underscores as private attributes
    // and rejects them as fields, so strip them and regenerate a usable name
    // when nothing is left ("$schema" -> "schema", "名前" -> "field").
    n = n.replace(/^_+/, '');
    if (/^[0-9]/.test(n)) n = 'field_' + n;
    if (!n) n = 'field';
    if (KEYWORDS.has(n)) n = n + '_';
    if (RESERVED.has(n)) n = n + '_';
    return n;
  }

  // Returns the model source for `root`. Every BaseModel class it needs is
  // collected into `classes`, children before parents, so each annotated name
  // is defined above the class that references it.
  function jsonToPy(root, rootName) {
    rootName = rootName || 'Root';
    const classes = [];
    const used = new Set();

    function isPlainObject(v) {
      return v !== null && typeof v === 'object' && !Array.isArray(v);
    }

    function ensureUnique(base) {
      let candidate = base, i = 2;
      while (used.has(candidate)) candidate = base + (i++);
      used.add(candidate);
      return candidate;
    }

    // Class names come from key names, so `items` and `Items` would both
    // produce `ItemsModel`. Suffix rather than emit a duplicate class.
    function unique(base) {
      let n = String(base == null ? '' : base).replace(/[^A-Za-z0-9_]/g, '');
      if (!n || !/^[A-Za-z_]/.test(n)) n = 'Item' + n;
      n = n.charAt(0).toUpperCase() + n.slice(1);
      if (!/Model$/.test(n)) n += 'Model';
      return ensureUnique(n);
    }

    function mergeObjects(objs) {
      const merged = {};
      for (const item of objs) {
        for (const [k, v] of Object.entries(item)) {
          if (!(k in merged)) merged[k] = v;
        }
      }
      return merged;
    }

    function typeExpr(value, name) {
      if (value === null) return 'None';
      if (typeof value === 'boolean') return 'bool';
      if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
      if (typeof value === 'string') return 'str';
      if (Array.isArray(value)) {
        if (value.length === 0) return 'List[Any]';
        const seen = [];
        const objects = [];
        for (const item of value) {
          if (isPlainObject(item)) {
            objects.push(item);
          } else {
            const t = typeExpr(item, '');
            if (seen.indexOf(t) === -1) seen.push(t);
          }
        }
        if (objects.length > 0) {
          const inner = typeExpr(mergeObjects(objects), name);
          if (seen.indexOf(inner) === -1) seen.push(inner);
        }
        const joined = seen.length === 1 ? seen[0] : 'Union[' + seen.join(', ') + ']';
        return 'List[' + joined + ']';
      }
      if (isPlainObject(value)) {
        const className = unique(name);
        classes.push(modelClass(value, className));
        return className;
      }
      return 'Any';
    }

    function modelClass(obj, className) {
      const lines = [];
      const taken = new Set();
      for (const [k, v] of Object.entries(obj)) {
        let field = pyName(k);
        // Two JSON keys can sanitise to the same name ("a-b" and "a_b", or
        // "class" and "class_"). Keep both fields and give the later one a
        // numeric suffix, with its own alias so each key still maps back.
        if (taken.has(field)) {
          let n = 2;
          while (taken.has(field + '_' + n)) n++;
          field = field + '_' + n;
        }
        taken.add(field);
        const alias = field === k ? null : k;
        const optional = v === null;
        const typeStr = optional ? 'Optional[Any]' : typeExpr(v, capitalize(k));
        lines.push({ field, type: typeStr, optional, alias });
      }
      return { name: className, lines };
    }

    function render(cls) {
      const head = 'class ' + cls.name + '(BaseModel):\n';
      if (cls.lines.length === 0) return head + '    pass';
      return head + cls.lines.map((l) => {
        let s = '    ' + l.field + ': ' + l.type;
        // Check for null, not truthiness: an empty JSON key "" is a real key
        // and must keep Field(alias="") to round-trip.
        if (l.alias !== null) s += ' = Field(' + (l.optional ? 'None, ' : '') + 'alias=' + JSON.stringify(l.alias) + ')';
        else if (l.optional) s += ' = None';
        return s;
      }).join('\n');
    }

    const rootType = typeExpr(root, isPlainObject(root) ? rootName : 'Item');
    let body = classes.map(render).join('\n\n');
    if (!isPlainObject(root)) {
      // A scalar or array root has no class of its own; emit a type alias.
      body = (body ? body + '\n\n' : '') + unique(rootName) + ' = ' + rootType;
    }
    return body;
  }

  const $ = (id) => document.getElementById(id);
  const input = $('input');
  const outputSection = $('output-section');
  const errorSection = $('error-section');
  const output = $('output');
  const errorOut = $('error-out');

  $('generate').addEventListener('click', function () {
    const raw = input.value.trim();
    if (!raw) { showToast('Please paste some JSON first.'); return; }
    try {
      const obj = JSON.parse(raw);
      const body = jsonToPy(obj, 'Root');
      const header = 'from pydantic import BaseModel, Field\nfrom typing import Any, List, Optional, Union\n\n';
      output.textContent = header + body + '\n';
      outputSection.style.display = 'block';
      errorSection.style.display = 'none';
    } catch (e) {
      errorOut.textContent = e.message;
      errorSection.style.display = 'block';
      outputSection.style.display = 'none';
    }
  });

  $('sample').addEventListener('click', function () {
    input.value = JSON.stringify({
      id: 1,
      name: "Bob",
      email: "bob@example.com",
      age: null,
      active: true,
      scores: [98.5, 87, 95],
      tags: ["admin", "editor"],
      address: {
        street: "123 Main St",
        city: "New York",
        zip_code: 10001
      }
    }, null, 2);
  });

  $('clear').addEventListener('click', function () {
    input.value = '';
    outputSection.style.display = 'none';
    errorSection.style.display = 'none';
  });

  $('copy').addEventListener('click', async function () {
    try {
      await navigator.clipboard.writeText(output.textContent);
      $('copy').textContent = 'Copied!';
      setTimeout(() => $('copy').textContent = 'Copy', 1200);
    } catch {
      $('copy').textContent = 'Failed';
      setTimeout(() => $('copy').textContent = 'Copy', 1200);
    }
  });
})();
