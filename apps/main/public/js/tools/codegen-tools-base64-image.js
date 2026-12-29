(function () {
  const $ = id => document.getElementById(id);

  const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  let lastDataUri = null;

  function formatBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  function b64FromText(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  }

  function byteSize(b64) {
    return Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  }

  function sniffMime(b64) {
    if (b64.indexOf('iVBORw0KGgo') === 0) return 'image/png';
    if (b64.indexOf('/9j/') === 0) return 'image/jpeg';
    if (b64.indexOf('R0lGOD') === 0) return 'image/gif';
    if (b64.indexOf('UklGR') === 0) return 'image/webp';
    if (b64.indexOf('PHN2Zy') === 0) return 'image/svg+xml';
    if (b64.indexOf('JVBERi') === 0) return 'application/pdf';
    if (b64.indexOf('<svg') === 0) return 'image/svg+xml';
    return null;
  }

  function analyze(rawInput) {
    const input = String(rawInput).trim();
    if (!input) throw new Error('Paste some base64 data first.');

    let mime = null;
    let b64 = input;

    // data URI prefix?
    const m = /^data:([^;,]+)(;[^,]*,)(.*)$/s.exec(input);
    if (m) {
      if (m[2].indexOf(';base64') === -1) {
        throw new Error('Only base64-encoded data URIs are supported (data:&lt;mime&gt;;base64,...).');
      }
      mime = m[1];
      b64 = m[3];
    }

    b64 = b64.replace(/\s+/g, '');

    if (mime === null && /^<svg[\s>]/i.test(input)) {
      mime = 'image/svg+xml';
      b64 = b64FromText(input);
    }

    if (!b64) throw new Error('Empty input.');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 !== 0) {
      throw new Error('Input is not valid base64. Check the string and try again.');
    }
    if (mime === null) {
      mime = sniffMime(b64);
      if (mime === null) {
        throw new Error('Could not detect the image type. Use a full data URI like data:image/png;base64,... so the MIME type is explicit.');
      }
    }
    if (mime === 'application/pdf') {
      throw new Error('That payload is a PDF (application/pdf), not an image. This tool only handles images.');
    }
    if (mime.indexOf('image/') !== 0) {
      throw new Error('Unsupported MIME type: ' + mime + '. Expected an image/* type.');
    }
    return { mime, b64, bytes: byteSize(b64), dataUri: 'data:' + mime + ';base64,' + b64 };
  }

  function showPreview(res) {
    $('preview').src = res.dataUri;
    $('meta').textContent = res.mime + ' · ' + formatBytes(res.bytes);
    $('out-section').style.display = 'block';
    $('err-section').style.display = 'none';
    lastDataUri = res.dataUri;
  }

  function showError(msg) {
    $('err-out').textContent = msg;
    $('err-section').style.display = 'block';
    $('out-section').style.display = 'none';
  }

  $('mode').addEventListener('change', () => {
    const enc = $('mode').value === 'encode';
    $('decode-section').style.display = enc ? 'none' : 'block';
    $('encode-section').style.display = enc ? 'block' : 'none';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });

  $('gen').addEventListener('click', () => {
    $('err-section').style.display = 'none';
    try {
      showPreview(analyze($('input').value));
    } catch (e) {
      showError(e.message);
    }
  });

  $('sample').addEventListener('click', () => {
    $('input').value = PNG_1x1;
    $('gen').click();
  });

  $('clear').addEventListener('click', () => {
    $('input').value = '';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });

  $('clear-file').addEventListener('click', () => {
    $('file').value = '';
    $('data-uri').value = '';
    $('out-section').style.display = 'none';
    $('err-section').style.display = 'none';
  });

  $('file').addEventListener('change', () => {
    const f = $('file').files[0];
    $('err-section').style.display = 'none';
    if (!f) return;
    if (f.type.indexOf('image/') !== 0) {
      showError('Please choose an image file (PNG, JPEG, GIF, WebP or SVG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const uri = String(reader.result);
      const b64 = uri.split(',')[1] || '';
      $('data-uri').value = uri;
      $('preview').src = uri;
      $('meta').textContent = (f.type || 'image') + ' · ' + formatBytes(f.size) + ' · ' + formatBytes(byteSize(b64)) + ' (base64)';
      $('out-section').style.display = 'block';
      lastDataUri = uri;
    };
    reader.onerror = () => showError('Could not read the file.');
    reader.readAsDataURL(f);
  });

  $('download').addEventListener('click', () => {
    if (!lastDataUri) return;
    const m = /^data:([^;,]+);base64,(.*)$/s.exec(lastDataUri);
    if (!m) return;
    const mime = m[1];
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: mime });
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[mime] || 'bin';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'image-' + Date.now() + '.' + ext;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $('copy').addEventListener('click', async () => {
    if (!lastDataUri) return;
    try {
      await navigator.clipboard.writeText(lastDataUri);
      $('copy').textContent = 'Copied!';
      setTimeout(() => { $('copy').textContent = 'Copy data URI'; }, 1200);
    } catch {}
  });
})();
