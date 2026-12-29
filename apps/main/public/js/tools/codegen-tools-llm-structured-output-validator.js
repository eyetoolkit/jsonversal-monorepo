(function () {
  var $ = function (id) { return document.getElementById(id); };

  var PRESETS = {
    openai: {
      name: 'OpenAI Function Call',
      schema: {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "required": ["name", "arguments"],
        "properties": {
          "name": { "type": "string", "description": "Function name" },
          "arguments": { "type": "object", "description": "Function arguments" }
        }
      }
    },
    anthropic: {
      name: 'Anthropic Tool Use',
      schema: {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "required": ["type", "id", "name", "input"],
        "properties": {
          "type": { "const": "tool_use" },
          "id": { "type": "string", "description": "Unique request id" },
          "name": { "type": "string", "description": "Tool name" },
          "input": { "type": "object", "description": "Tool parameters" }
        }
      }
    },
    gemini: {
      name: 'Gemini Structured Output',
      schema: {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "required": ["summary", "tags", "action"],
        "properties": {
          "summary": { "type": "string", "description": "Brief response summary" },
          "tags": { "type": "array", "items": { "type": "string" }, "maxItems": 5 },
          "action": {
            "type": "object",
            "properties": {
              "type": { "type": "string", "enum": ["approve", "reject", "delegate", "clarify"] },
              "reason": { "type": "string" }
            },
            "required": ["type"]
          }
        }
      }
    },
    classification: {
      name: 'Intent Classifier',
      schema: {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "required": ["intent", "confidence"],
        "properties": {
          "intent": { "type": "string", "enum": ["question", "command", "data_request", "greeting", "complaint", "other"] },
          "confidence": { "type": "number", "minimum": 0, "maximum": 1 },
          "response": { "type": "string", "description": "Suggested response text" },
          "entities": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": { "type": "string" },
                "type": { "type": "string", "enum": ["person", "place", "organization", "time", "amount", "product"] }
              },
              "required": ["name", "type"]
            }
          }
        }
      }
    },
    extraction: {
      name: 'Entity Extraction',
      schema: {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "type": "object",
        "required": ["entities"],
        "properties": {
          "entities": {
            "type": "array",
            "items": {
              "type": "object",
              "properties": {
                "name": { "type": "string" },
                "type": { "type": "string", "enum": ["PERSON", "ORGANIZATION", "LOCATION", "DATE", "AMOUNT", "PRODUCT", "EVENT"] },
                "confidence": { "type": "number", "minimum": 0, "maximum": 1 },
                "context": { "type": "string" }
              },
              "required": ["name", "type", "confidence"]
            }
          }
        }
      }
    }
  };

  // Reuse the validator from json-schema-validator
  function walk(value, schema, path, errors) {
    if (!schema || typeof schema !== 'object') return;
    if (schema.type) {
      var types = Array.isArray(schema.type) ? schema.type : [schema.type];
      var ok = types.some(function (t) {
        if (t === 'number') return typeof value === 'number' && !Number.isNaN(value);
        if (t === 'integer') return typeof value === 'number' && Number.isInteger(value);
        if (t === 'string') return typeof value === 'string';
        if (t === 'boolean') return typeof value === 'boolean';
        if (t === 'null') return value === null;
        if (t === 'array') return Array.isArray(value);
        if (t === 'object') return typeof value === 'object' && value !== null && !Array.isArray(value);
        return true;
      });
      if (!ok) {
        var typeStr = types.join(' | ');
        var got = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
        errors.push({ path: path || '(root)', keyword: 'type', message: 'Expected ' + typeStr + ', got ' + got });
        return;
      }
    }
    if ('enum' in schema && !schema.enum.some(function (e) { return JSON.stringify(e) === JSON.stringify(value); })) {
      errors.push({ path: path || '(root)', keyword: 'enum', message: 'Value must be one of: ' + schema.enum.map(JSON.stringify).join(', ') });
    }
    if ('const' in schema && JSON.stringify(schema.const) !== JSON.stringify(value)) {
      errors.push({ path: path || '(root)', keyword: 'const', message: 'Must equal ' + JSON.stringify(schema.const) });
    }
    if (typeof value === 'string') {
      if ('minLength' in schema && value.length < schema.minLength) errors.push({ path: path || '(root)', keyword: 'minLength', message: 'String length ' + value.length + ' < ' + schema.minLength });
      if ('maxLength' in schema && value.length > schema.maxLength) errors.push({ path: path || '(root)', keyword: 'maxLength', message: 'String length ' + value.length + ' > ' + schema.maxLength });
    }
    if (typeof value === 'number') {
      if ('minimum' in schema && value < schema.minimum) errors.push({ path: path || '(root)', keyword: 'minimum', message: value + ' < ' + schema.minimum });
      if ('maximum' in schema && value > schema.maximum) errors.push({ path: path || '(root)', keyword: 'maximum', message: value + ' > ' + schema.maximum });
    }
    if (Array.isArray(value)) {
      if ('minItems' in schema && value.length < schema.minItems) errors.push({ path: path || '(root)', keyword: 'minItems', message: 'Array has ' + value.length + ' < ' + schema.minItems });
      if ('maxItems' in schema && value.length > schema.maxItems) errors.push({ path: path || '(root)', keyword: 'maxItems', message: 'Array has ' + value.length + ' > ' + schema.maxItems });
      if (schema.items) { value.forEach(function (item, i) { walk(item, schema.items, (path ? path + '.' : '') + '[' + i + ']', errors); }); }
    }
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      if (Array.isArray(schema.required)) {
        schema.required.forEach(function (r) {
          if (!(r in value)) errors.push({ path: path || '(root)', keyword: 'required', message: 'Missing required property "' + r + '"' });
        });
      }
      if (schema.properties) {
        for (var key in schema.properties) {
          if (schema.properties.hasOwnProperty(key) && key in value) {
            walk(value[key], schema.properties[key], (path ? path + '.' : '') + key, errors);
          }
        }
        if (schema.additionalProperties === false) {
          Object.keys(value).forEach(function (k) {
            if (!(k in schema.properties)) errors.push({ path: path || '(root)', keyword: 'additionalProperties', message: 'Extra property "' + k + '" not allowed' });
          });
        }
      }
    }
  }

  function doValidate() {
    $('resultBox').style.display = '';
    $('errors').innerHTML = '';
    var schema, output;
    try { schema = JSON.parse($('schema').value); }
    catch (e) { $('resultBadge').className = 'bad-badge'; $('resultBadge').textContent = 'Invalid Schema'; $('resultSummary').textContent = e.message; return; }
    try { output = JSON.parse($('output').value); }
    catch (e) { $('resultBadge').className = 'bad-badge'; $('resultBadge').textContent = 'Invalid LLM Output'; $('resultSummary').textContent = e.message + '  — the LLM did not return valid JSON.'; return; }

    var errors = [];
    walk(output, schema, '', errors);

    if (errors.length === 0) {
      $('resultBadge').className = 'ok-badge';
      $('resultBadge').textContent = '✓ Valid';
      $('resultSummary').textContent = 'LLM output matches schema perfectly.';
    } else {
      $('resultBadge').className = 'bad-badge';
      $('resultBadge').textContent = '✗ Invalid';
      $('resultSummary').textContent = errors.length + ' violation' + (errors.length > 1 ? 's' : '') + ' found. Check your prompt or tighten the schema.';
      errors.forEach(function (err) {
        var div = document.createElement('div');
        div.className = 'err-item';
        div.innerHTML = '<span class="err-kw">' + err.keyword + '</span><span class="err-path">' + (err.path || '(root)') + '</span><div class="err-msg">' + err.message + '</div>';
        $('errors').appendChild(div);
      });
    }
  }

  $('loadPreset').addEventListener('click', function () {
    var key = $('preset').value;
    if (key === 'custom') return;
    $('schema').value = JSON.stringify(PRESETS[key].schema, null, 2);
    $('output').value = '';
    $('resultBox').style.display = 'none';
  });

  $('validate').addEventListener('click', doValidate);
  $('formatSchema').addEventListener('click', function () {
    try { $('schema').value = JSON.stringify(JSON.parse($('schema').value), null, 2); }
    catch (e) { alert('Invalid JSON: ' + e.message); }
  });
  $('genMock').addEventListener('click', function () {
    var schema;
    try { schema = JSON.parse($('schema').value); }
    catch (e) { alert('Invalid schema: ' + e.message); return; }
    // Minimal mock generator
    function gen(s) {
      if (!s) return null;
      if (s.const !== undefined) return s.const;
      if (s.enum) return s.enum[Math.floor(Math.random() * s.enum.length)];
      var t = s.type; if (Array.isArray(t)) t = t[0];
      switch (t) {
        case 'string': return s.format === 'email' ? 'user@example.com' : s.format === 'date-time' ? new Date().toISOString() : 'sample';
        case 'integer': case 'number': return Math.round((s.minimum || 0) + Math.random() * ((s.maximum || 100) - (s.minimum || 0)));
        case 'boolean': return Math.random() > 0.5;
        case 'null': return null;
        case 'array': var arr = []; var n = s.minItems || 1; for (var i = 0; i < n; i++) arr.push(gen(s.items || {})); return arr;
        case 'object':
          var o = {}; var req = s.required || [];
          if (s.properties) for (var k in s.properties) if (s.properties.hasOwnProperty(k) && (req.indexOf(k) > -1 || Math.random() > 0.3)) o[k] = gen(s.properties[k]);
          return o;
      }
      return 'sample';
    }
    $('output').value = JSON.stringify(gen(schema), null, 2);
  });
  $('clear').addEventListener('click', function () {
    $('schema').value = ''; $('output').value = ''; $('resultBox').style.display = 'none';
  });

  // seed with classification preset
  $('preset').value = 'classification';
  $('schema').value = JSON.stringify(PRESETS.classification.schema, null, 2);
  $('output').value = JSON.stringify({ intent: 'question', confidence: 0.92, response: 'Yes, here are the details...', entities: [{ name: 'OpenAI', type: 'organization', confidence: 0.98 }] }, null, 2);
})();
