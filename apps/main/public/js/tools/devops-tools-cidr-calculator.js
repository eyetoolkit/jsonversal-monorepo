(function () {
  const $ = id => document.getElementById(id);

  function ipToInt(ip) {
    const parts = ip.split('.');
    if (parts.length !== 4) throw new Error('Invalid IPv4 address.');
    let v = 0;
    for (const p of parts) {
      if (!/^\d{1,3}$/.test(p)) throw new Error(`Invalid octet "${p}".`);
      const n = parseInt(p, 10);
      if (n > 255) throw new Error(`Invalid octet "${p}".`);
      v = (v << 8) | n;
    }
    return v >>> 0;
  }
  function intToIp(n) {
    return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  }
  function maskInt(prefix) {
    if (prefix === 0) return 0;
    return (~0 << (32 - prefix)) >>> 0;
  }
  function bin(n) {
    return n.toString(2).padStart(32, '0').replace(/(.{8})/g, '$1 ').trim();
  }

  $('calc').addEventListener('click', () => {
    const raw = $('cidr').value.trim();
    $('err-section').style.display = 'none';
    if (!raw) { showToast('Enter an IP or CIDR first.'); return; }
    try {
      if (raw.includes(':')) throw new Error('IPv6 is not supported — enter an IPv4 address such as 10.0.0.0/24.');
      const parts = raw.split('/').map(s => s.trim());
      const ip = ipToInt(parts[0]);
      let prefix = 32;
      if (parts.length === 2) {
        if (!/^\d{1,2}$/.test(parts[1])) throw new Error('Prefix must be a whole number between 0 and 32.');
        prefix = parseInt(parts[1], 10);
        if (prefix > 32) throw new Error('Prefix must be between 0 and 32.');
      } else if (parts.length > 2) {
        throw new Error('Use IP/prefix format, e.g. 192.168.1.0/24');
      }
      const mask = maskInt(prefix);
      const wildcard = (~mask) >>> 0;
      const network = (ip & mask) >>> 0;
      const broadcast = (network | wildcard) >>> 0;
      const total = Math.pow(2, 32 - prefix);
      const usable = prefix >= 31 ? total : Math.max(0, total - 2);
      const first = prefix >= 31 ? network : (network + 1) >>> 0;
      const last = prefix >= 31 ? broadcast : (broadcast - 1) >>> 0;

      const rows = [
        ['Address', intToIp(ip)],
        ['CIDR', `${intToIp(ip)}/${prefix}`],
        ['Subnet mask', intToIp(mask)],
        ['Wildcard mask', intToIp(wildcard)],
        ['Network address', intToIp(network)],
        ['Broadcast address', intToIp(broadcast)],
        ['First usable host', intToIp(first)],
        ['Last usable host', intToIp(last)],
        ['Usable hosts', String(usable)],
        ['Total addresses', String(total)],
        ['Binary (network)', bin(network)]
      ];
      $('out').innerHTML =
        '<dl class="kv">' +
        rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('') +
        '</dl>';
      $('out-section').style.display = 'block';
    } catch (e) {
      $('err').textContent = e.message;
      $('err-section').style.display = 'block';
      $('out-section').style.display = 'none';
    }
  });

  $('sample').addEventListener('click', () => { $('cidr').value = '192.168.1.0/24'; });

  $('cidr').addEventListener('keydown', e => { if (e.key === 'Enter') $('calc').click(); });
})();
