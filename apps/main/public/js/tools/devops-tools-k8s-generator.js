(function () {
  const $ = id => document.getElementById(id);

  function yamlStr(s) {
    if (/[:#\{\}\[\],&*!|>'"%@`\n]|^\s|\s$/.test(s)) {
      return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
    }
    return s;
  }

  function parseLabels(str) {
    const out = {};
    for (const part of str.split(',')) {
      const t = part.trim();
      if (!t) continue;
      const eq = t.indexOf('=');
      if (eq < 1) throw new Error(`Bad label "${t}"  — use key=value.`);
      out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
    }
    return out;
  }

  function labelsYaml(labels, indent) {
    const pad = ' '.repeat(indent);
    return Object.entries(labels)
      .map(([k, v]) => `${pad}${yamlStr(k)}: ${yamlStr(v)}`)
      .join('\n');
  }

  $('kind').addEventListener('change', () => {
    const kind = $('kind').value;
    $('deployment-fields').style.display = kind === 'deployment' ? 'block' : 'none';
    $('service-fields').style.display = kind === 'service' ? 'block' : 'none';
    $('ingress-fields').style.display = kind === 'ingress' ? 'block' : 'none';
    $('labels-row').style.display = kind === 'service' ? 'none' : 'block';
  });

  $('gen').addEventListener('click', () => {
    try {
      const kind = $('kind').value;
      const name = $('name').value.trim();
      const ns = $('ns').value.trim();
      if (!name) throw new Error('Name is required.');
      const labels = parseLabels($('labels').value);
      if (Object.keys(labels).length === 0) throw new Error('At least one label is required - the Deployment selector and Service selector are built from it.');
      if (!/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(name) || name.length > 253) {
        throw new Error('Name must be lowercase alphanumeric, "-" or "." (DNS-1123), e.g. my-app.');
      }
      if (ns && (!/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(ns) || ns.length > 63)) {
        throw new Error('Namespace must be a lowercase DNS-1123 label, e.g. default.');
      }

      let yaml = '';
      if (kind === 'deployment') {
        const image = $('image').value.trim();
        const replicas = parseInt($('replicas').value, 10);
        const port = parseInt($('port').value, 10);
        if (!image) throw new Error('Image is required.');
        if (isNaN(replicas) || replicas < 1) throw new Error('Replicas must be at least 1.');
        if (isNaN(port) || port < 1 || port > 65535) throw new Error('Invalid container port.');
        yaml = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${yamlStr(name)}
  namespace: ${yamlStr(ns)}
  labels:
${labelsYaml(labels, 4)}
spec:
  replicas: ${replicas}
  selector:
    matchLabels:
${labelsYaml(labels, 6)}
  template:
    metadata:
      labels:
${labelsYaml(labels, 8)}
    spec:
      containers:
      - name: ${yamlStr(name)}
        image: ${yamlStr(image)}
        ports:
        - containerPort: ${port}`;
      } else if (kind === 'service') {
        const type = $('svc-type').value;
        const svcPort = parseInt($('svc-port').value, 10);
        const target = parseInt($('target-port').value, 10);
        if (isNaN(svcPort) || svcPort < 1 || svcPort > 65535) throw new Error('Invalid service port.');
        if (isNaN(target) || target < 1 || target > 65535) throw new Error('Invalid target port.');
        const matchLabels = parseLabels($('labels').value);
        yaml = `apiVersion: v1
kind: Service
metadata:
  name: ${yamlStr(name)}
  namespace: ${yamlStr(ns)}
spec:
  type: ${type}
  selector:
${labelsYaml(matchLabels, 4)}
  ports:
  - port: ${svcPort}
    targetPort: ${target}
    protocol: TCP`;
      } else { // ingress
        const host = $('ing-host').value.trim();
        const path = $('ing-path').value.trim() || '/';
        const service = $('ing-service').value.trim();
        const ingPort = parseInt($('ing-port').value, 10);
        const ingClass = $('ing-class').value.trim();
        if (!host) throw new Error('Host is required.');
        if (!service) throw new Error('Backend service is required.');
        if (isNaN(ingPort) || ingPort < 1 || ingPort > 65535) throw new Error('Invalid backend port.');
        yaml = `apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: ${yamlStr(name)}
  namespace: ${yamlStr(ns)}
  labels:
${labelsYaml(labels, 4)}
spec:
  ingressClassName: ${yamlStr(ingClass)}
  rules:
  - host: ${yamlStr(host)}
    http:
      paths:
      - path: ${yamlStr(path)}
        pathType: Prefix
        backend:
          service:
            name: ${yamlStr(service)}
            port:
              number: ${ingPort}`;
      }
      $('output').textContent = yaml;
      $('out-section').style.display = 'block';
    } catch (e) {
      showToast(e.message);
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
