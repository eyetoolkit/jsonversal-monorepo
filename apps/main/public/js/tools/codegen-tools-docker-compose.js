(function () {
  const $ = id => document.getElementById(id);

  function yamlStr(s) {
    if (/[:#\{\}\[\],&*!|>'"%@`\n]|^\s|\s$/.test(s)) {
      return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    }
    return s;
  }

  let svcCount = 0;

  function addService(name, image, hport, cport, volume, env) {
    const div = document.createElement('div');
    div.className = 'svc';
    div.dataset.index = svcCount;
    div.innerHTML = `
      <div class="row" style="justify-content:space-between;">
        <strong>Service ${svcCount + 1}</strong>
        <button class="ghost" type="button" data-remove="${svcCount}">Remove</button>
      </div>
      <div class="svc-row">
        <div><label>Name</label><input data-f="name" aria-label="Name" type="text" value="${name}" /></div>
        <div><label>Image</label><input data-f="image" aria-label="Image" type="text" value="${image}" placeholder="nginx:1.27" /></div>
        <div><label>Host port</label><input data-f="hport" aria-label="Host port" type="number" min="0" max="65535" value="${hport}" /></div>
        <div><label>Container port</label><input data-f="cport" aria-label="Container port" type="number" min="1" max="65535" value="${cport}" /></div>
      </div>
      <div class="svc-row">
        <div><label>Volume (name:path)</label><input data-f="volume" aria-label="Volume (name:path)" type="text" value="${volume}" placeholder="data:/var/lib/example" /></div>
        <div><label>Env (KEY=value, comma separated)</label><input data-f="env" aria-label="Env (KEY=value, comma separated)" type="text" value="${env}" placeholder="NODE_ENV=production" /></div>
      </div>`;
    $('services').appendChild(div);
    svcCount++;
    div.querySelector('[data-remove]').addEventListener('click', () => div.remove());
  }

  function readServices() {
    const list = [];
    document.querySelectorAll('#services .svc').forEach(div => {
      const f = {};
      div.querySelectorAll('[data-f]').forEach(inp => { f[inp.dataset.f] = inp.value.trim(); });
      list.push(f);
    });
    return list;
  }

  $('add').addEventListener('click', () => addService('web', 'nginx:1.27', '8080', '80', '', ''));
  addService('web', 'nginx:1.27', '8080', '80', '', '');

  $('gen').addEventListener('click', () => {
    $('err-section').style.display = 'none';
    $('out-section').style.display = 'none';
    try {
      const project = $('project').value.trim() || 'myapp';
      const version = $('version').value;
      const services = readServices();
      if (!services.length) throw new Error('Add at least one service.');

      const out = [];
      out.push(`version: "${version}"`);
      out.push('');
      out.push('services:');
      for (const s of services) {
        if (!s.name) throw new Error('Every service needs a name.');
        if (!s.image) throw new Error(`Service "${s.name}" needs an image.`);
        out.push(`  ${yamlStr(s.name)}:`);
        out.push(`    image: ${yamlStr(s.image)}`);
        const hport = parseInt(s.hport, 10);
        const cport = parseInt(s.cport, 10);
        if (s.hport && s.cport) {
          if (isNaN(cport) || cport < 1 || cport > 65535) throw new Error(`Service "${s.name}" has an invalid container port.`);
          out.push(`    ports:`);
          out.push(`      - "${hport}:${cport}"`);
        }
        if (s.volume) {
          out.push(`    volumes:`);
          out.push(`      - ${yamlStr(s.volume)}`);
        }
        if (s.env) {
          out.push(`    environment:`);
          for (const pair of s.env.split(',')) {
            const p = pair.trim();
            if (!p) continue;
            const eq = p.indexOf('=');
            if (eq < 1) throw new Error(`Bad env entry "${p}" in "${s.name}"  — use KEY=value.`);
            out.push(`      ${yamlStr(p.slice(0, eq))}: ${yamlStr(p.slice(eq + 1))}`);
          }
        }
      }
      $('output').textContent = out.join('\n');
      $('out-section').style.display = 'block';
    } catch (e) {
      $('err-out').textContent = e.message;
      $('err-section').style.display = 'block';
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
