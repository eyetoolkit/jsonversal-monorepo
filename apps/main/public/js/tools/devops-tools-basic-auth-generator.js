(function () {
  var $ = function (id) { return document.getElementById(id); };

  function encodeAuth(user, pass) {
    var str = user + ':' + pass;
    var bytes = new TextEncoder().encode(str);
    var binary = ''; for (var i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }

  function decodeAuth(raw) {
    var b64 = raw.trim();
    if (b64.toLowerCase().indexOf('basic ') === 0) b64 = b64.slice(6).trim();
    try {
      var binary = atob(b64);
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      var decoded = new TextDecoder().decode(bytes);
      var idx = decoded.indexOf(':');
      if (idx === -1) return { error: 'Invalid format: no colon separator' };
      return { username: decoded.slice(0, idx), password: decoded.slice(idx + 1) };
    } catch (e) { return { error: 'Invalid Base64: ' + e.message }; }
  }

  function run() {
    var mode = $('mode').value;
    if (mode === 'encode') {
      var user = $('username').value; var pass = $('password').value;
      if (!user && !pass) { $('output').textContent = ''; $('curl').textContent = ''; return; }
      var b64 = encodeAuth(user, pass);
      $('output').textContent = 'Authorization: Basic ' + b64;
      $('curl').textContent = 'curl -H "Authorization: Basic ' + b64 + '" https://api.example.com/';
    } else {
      var input = $('authInput').value.trim();
      if (!input) { $('output').textContent = ''; $('curl').textContent = ''; return; }
      var r = decodeAuth(input);
      if (r.error) { $('output').innerHTML = '<span style="color:var(--danger)">' + r.error + '</span>'; $('curl').textContent = ''; return; }
      $('output').textContent = 'Username: ' + r.username + '\nPassword: ' + r.password;
      $('curl').textContent = '';
    }
  }

  $('mode').addEventListener('change', function () {
    var mode = $('mode').value;
    $('encode-mode').style.display = mode === 'encode' ? '' : 'none';
    $('decode-mode').style.display = mode === 'decode' ? '' : 'none';
    run();
  });
  $('username').addEventListener('input', run);
  $('password').addEventListener('input', run);
  $('authInput').addEventListener('input', run);
  $('run').addEventListener('click', run);
  $('copyAuth').addEventListener('click', function () {
    var mode = $('mode').value;
    if (mode === 'encode') {
      var user = $('username').value; var pass = $('password').value;
      navigator.clipboard.writeText('Authorization: Basic ' + encodeAuth(user, pass));
    } else {
      navigator.clipboard.writeText($('authInput').value.trim());
    }
  });
  $('copyCurl').addEventListener('click', function () { navigator.clipboard.writeText($('curl').textContent); });

  // seed
  $('username').value = 'api-user';
  $('password').value = 's3cret-p@ss';
  run();
})();
