(function () {
  var $ = function (id) { return document.getElementById(id); };

  var FIRST_NAMES = ['Alice','Bob','Charlie','Diana','Eve','Frank','Grace','Henry','Ivy','Jack','Kate','Leo','Mia','Noah','Olivia','Peter','Quinn','Rose','Sam','Tina','Uma','Vince','Wendy','Xander','Yara','Zane'];
  var LAST_NAMES = ['Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Wilson','Martinez','Anderson','Taylor','Thomas','Moore','Jackson','Martin','Lee','Perez','Thompson','White','Harris','Sanchez','Clark','Ramirez','Lewis','Robinson','Walker','Young','Allen','King'];
  var EMAIL_DOMAINS = ['gmail.com','yahoo.com','outlook.com','example.com','company.org','mail.io','protonmail.com','fastmail.fm'];
  var COMPANY_NAMES = ['Acme','Globex','Initech','Umbrella','Stark Industries','Wayne Enterprises','Wonka','Hooli','Pied Piper','Soylent','Cyberdyne','Tyrell','Aperture','Black Mesa','Dunder Mifflin','Los Pollos','Bluth','Oceanic','Dharma','Stark'];
  var CITIES = ['New York','Los Angeles','Chicago','Houston','Phoenix','Philadelphia','San Antonio','San Diego','Dallas','San Jose','Austin','Jacksonville','Fort Worth','Columbus','Charlotte','San Francisco','Indianapolis','Seattle','Denver','Boston'];
  var WORDS = ['quick','brown','fox','jumps','lazy','dog','hello','world','lorem','ipsum','dolor','sit','amet','consectetur','adipiscing','elit','sed','do','eiusmod','tempor','incididunt','labore','magna','aliqua','enim','ad','minim','veniam','quis','nostrud','exercitation','ullamco','laboris','nisi','aliquip','ex','ea','commodo','consequat','duis','aute','irure','reprehenderit','voluptate','velit','esse','cillum','fugiat','nulla','pariatur','excepteur','sint','occaecat','cupidatat','non','proident','sunt','culpa','qui','officia','deserunt','mollit','anim','id','est','laborum'];

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
  function randFloat(min, max) { return +(Math.random() * (max - min) + min).toFixed(4); }

  function randomString(len) {
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var s = ''; for (var i = 0; i < len; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  }

  function generateEmail() {
    return pick(FIRST_NAMES).toLowerCase() + '.' + pick(LAST_NAMES).toLowerCase() + randInt(1,999) + '@' + pick(EMAIL_DOMAINS);
  }
  function generatePhone() { return '+' + randInt(1,9) + '-' + randInt(100,999) + '-' + randInt(100,999) + '-' + randInt(1000,9999); }
  function generateName() { return pick(FIRST_NAMES) + ' ' + pick(LAST_NAMES); }
  function generateCompany() { return pick(COMPANY_NAMES) + ' Inc.'; }
  function generateAddress() { return randInt(1,9999) + ' ' + pick(WORDS).charAt(0).toUpperCase() + pick(WORDS) + ' ' + pick(CITIES) + ', ' + pick(['CA','NY','TX','FL','IL','PA','OH','GA','NC','MI']) + ' ' + randInt(10000,99999); }
  function generateUuid() {
    var h = '0123456789abcdef'; var s = '';
    for (var i = 0; i < 36; i++) s += (i === 8 || i === 13 || i === 18 || i === 23 ? '-' : h.charAt(Math.floor(Math.random()*16)));
    s = s.substr(0, 14) + '4' + s.substr(15);
    return s;
  }
  function generateDate() {
    var d = new Date(Date.now() - Math.floor(Math.random() * 365 * 86400000 * 10));
    return d.toISOString();
  }

  function detectStringKind(str) {
    if (/^[\w.+-]+@[\w.-]+\.\w+$/.test(str)) return 'email';
    if (/^\+?[\d\-()\s]{7,}$/.test(str)) return 'phone';
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str)) return 'uuid';
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return 'date';
    if (/^https?:\/\//.test(str)) return 'url';
    if (str.length < 20 && str.indexOf(' ') === -1) return 'short';
    return 'text';
  }

  function genValueFromSample(sample) {
    if (sample === null) return null;
    if (typeof sample === 'boolean') return Math.random() > 0.5;
    if (typeof sample === 'number') {
      var isInt = Number.isInteger(sample);
      // Generate numbers near the sample value, not symmetrically around zero
      var s = sample;
      var spread = Math.max(Math.abs(s) * 0.5, 1);
      var lo, hi;
      if (s >= 0) { lo = Math.max(0, s - spread); hi = s + spread; }
      else { lo = s - spread; hi = Math.min(0, s + spread); }
      if (isInt) { lo = Math.floor(lo); hi = Math.ceil(hi); if (lo === hi) hi = lo + 1; return randInt(lo, hi); }
      return randFloat(lo, hi);
    }
    if (typeof sample === 'string') {
      var kind = detectStringKind(sample);
      switch (kind) {
        case 'email': return generateEmail();
        case 'phone': return generatePhone();
        case 'uuid': return generateUuid();
        case 'date': return generateDate();
        case 'url': return 'https://' + pick(WORDS) + '.' + pick(['com','org','io','dev','ai','net']);
        case 'short': return pick(WORDS);
        default: return WORDS.slice(0, randInt(3, 8)).join(' ');
      }
    }
    if (Array.isArray(sample)) {
      if (sample.length === 0) return [];
      var n = randInt(1, 5); var result = [];
      for (var i = 0; i < n; i++) result.push(genValueFromSample(sample[0]));
      return result;
    }
    if (typeof sample === 'object') {
      var o = {};
      for (var key in sample) {
        if (sample.hasOwnProperty(key)) {
          if (key.toLowerCase().indexOf('name') > -1 && typeof sample[key] === 'string') o[key] = generateName();
          else if (key.toLowerCase().indexOf('email') > -1) o[key] = generateEmail();
          else if (key.toLowerCase().indexOf('phone') > -1 || key.toLowerCase().indexOf('tel') > -1) o[key] = generatePhone();
          else if (key.toLowerCase().indexOf('company') > -1 || key.toLowerCase().indexOf('org') > -1) o[key] = generateCompany();
          else if (key.toLowerCase().indexOf('address') > -1 || key.toLowerCase().indexOf('city') > -1) o[key] = generateAddress();
          else if (key.toLowerCase().indexOf('id') > -1 && typeof sample[key] === 'string' && sample[key].length > 20) o[key] = generateUuid();
          else if (key.toLowerCase().indexOf('date') > -1 || key.toLowerCase().indexOf('time') > -1 || key.toLowerCase().indexOf('created') > -1 || key.toLowerCase().indexOf('updated') > -1) o[key] = generateDate();
          else o[key] = genValueFromSample(sample[key]);
        }
      }
      return o;
    }
    return null;
  }

  function genValueFromSchema(schema) {
    if (schema.enum) return schema.enum[randInt(0, schema.enum.length - 1)];
    if (schema.const !== undefined) return schema.const;
    var t = schema.type;
    if (Array.isArray(t)) t = t[0];
    switch (t) {
      case 'string':
        if (schema.format === 'email') return generateEmail();
        if (schema.format === 'date-time') return generateDate();
        if (schema.format === 'date') return generateDate().slice(0, 10);
        if (schema.format === 'uri') return 'https://' + pick(WORDS) + '.example.com/' + pick(WORDS);
        var len = schema.maxLength || randInt(5, 20);
        return WORDS.slice(0, randInt(Math.max(1, Math.floor(len / 5)), Math.max(2, Math.floor(len / 4)))).join(' ');
      case 'integer':
      case 'number':
        var min = schema.minimum !== undefined ? schema.minimum : -1000;
        var max = schema.maximum !== undefined ? schema.maximum : 1000;
        if (schema.multipleOf) { min = Math.ceil(min / schema.multipleOf) * schema.multipleOf; max = Math.floor(max / schema.multipleOf) * schema.multipleOf; }
        var isInt = t === 'integer';
        var v = isInt ? randInt(min, max) : randFloat(min, max);
        if (schema.multipleOf) v = Math.round(v / schema.multipleOf) * schema.multipleOf;
        return v;
      case 'boolean': return Math.random() > 0.5;
      case 'null': return null;
      case 'array':
        var minItems = schema.minItems || 0; var maxItems = schema.maxItems || 5;
        var n = randInt(minItems, maxItems); var arr = [];
        for (var i = 0; i < n; i++) arr.push(genValueFromSchema(schema.items || { type: 'string' }));
        return arr;
      case 'object':
        var o = {};
        var props = schema.properties || {};
        var required = schema.required || Object.keys(props);
        for (var k in props) {
          if (props.hasOwnProperty(k)) {
            if (required.indexOf(k) > -1 || Math.random() > 0.3) o[k] = genValueFromSchema(props[k]);
          }
        }
        if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
          for (var i = 0; i < randInt(1, 3); i++) {
            o['extra_' + randomString(4)] = genValueFromSchema(schema.additionalProperties);
          }
        }
        return o;
    }
    return WORDS[randInt(0, WORDS.length - 1)];
  }

  function run() {
    var raw = $('input').value.trim();
    if (!raw) { $('output').value = ''; return; }
    var count = Math.max(1, Math.min(500, parseInt($('count').value, 10) || 5));
    var indent = parseInt($('indent').value, 10);
    var mode = $('mode').value;

    try { var parsed = JSON.parse(raw); }
    catch (e) { $('output').value = 'Invalid JSON: ' + e.message; return; }

    var results = [];
    for (var i = 0; i < count; i++) {
      results.push(mode === 'schema' ? genValueFromSchema(parsed) : genValueFromSample(parsed));
    }
    $('output').value = JSON.stringify(results, null, indent);
  }

  $('gen').addEventListener('click', run);
  $('mode').addEventListener('change', run);
  $('count').addEventListener('change', run);
  $('indent').addEventListener('change', run);
  $('sample').addEventListener('click', function () {
    $('mode').value = 'sample';
    $('input').value = JSON.stringify({
      name: generateName(),
      email: generateEmail(),
      phone: generatePhone(),
      company: generateCompany(),
      age: randInt(18, 80),
      active: Math.random() > 0.5,
      score: randFloat(0, 100),
      createdAt: generateDate(),
      id: generateUuid(),
      tags: ['user', 'admin']
    }, null, 2);
    run();
  });
  $('copy').addEventListener('click', function () { navigator.clipboard.writeText($('output').value); });
  $('download').addEventListener('click', function () {
    var blob = new Blob([$('output').value], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mock-data.json';
    a.click();
  });

  // seed with a sample
  $('input').value = JSON.stringify({ name: 'Alice Smith', email: 'alice@example.com', age: 28, active: true, company: 'Globex Inc.', id: generateUuid() }, null, 2);
  $('count').value = 5;
  run();
})();
