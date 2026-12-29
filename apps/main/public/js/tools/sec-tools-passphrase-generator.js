(function () {
  const $ = id => document.getElementById(id);

  const WORDS = [
    'able','acid','acorn','actor','after','again','agent','alarm',
    'album','amber','angel','anger','ankle','apple','apply','april',
    'arena','arrow','audio','audit','august','bacon','badge','bagel',
    'baker','banana','banner','barrel','basin','beach','beacon','beam',
    'beans','beard','beetle','bench','berry','bible','bird','blade',
    'blank','blast','bliss','blitz','block','bloom','board','boat',
    'bolt','boost','border','bottle','branch','brand','brass','bread',
    'brick','bride','bridge','bright','bring','brisk','broad','bronze',
    'brook','broom','brown','brush','buck','budget','build','bulb',
    'bulk','bunch','burst','cabin','cable','cactus','cake','camel',
    'camera','camp','canal','candle','candy','canon','canyon','cape',
    'carbon','cargo','carpet','carrot','carry','cart','castle','catch',
    'cedar','cell','chalk','chant','chapel','charge','charm','chart',
    'chase','cheap','check','cheese','cherry','chess','chest','chick',
    'chief','child','chill','chime','chin','chip','choir','chord',
    'cider','circle','civic','clamp','clan','class','claw','clay',
    'cliff','climb','clock','cloud','clover','club','coach','coast',
    'cobra','cocoa','coffee','coil','coin','cold','collar','color',
    'comet','comic','comma','cone','cook','copper','coral','cord',
    'cork','corn','cosmos','couch','count','court','cover','cow',
    'crab','crack','craft','crane','crash','cream','creek','crew',
    'crib','crisp','crown','crust','cube','curve','cycle','dairy',
    'daisy','dance','dark','dart','dawn','deal','deck','deep',
    'deer','delta','dense','desk','diamond','dice','digit','dinner',
    'dirt','dish','dock','dome','door','dozen','draft','dragon',
    'drama','dream','dress','drift','drill','drink','drive','drop',
    'drum','dry','duck','duel','duke','dusk','dust','eagle',
    'earth','easel','east','edge','eight','elbow','elder','elf',
    'elk','elm','else','ember','empty','end','envy','epic',
    'equal','essay','event','evil','exit','extra','fairy','fall',
    'fame','fan','far','farm','fast','fat','fence','fern',
    'field','fig','file','find','fire','firm','fish','five'
  ];

  function randInt(n) {
    // Unbiased via rejection sampling: no modulo bias.
    const max = Math.floor(0xFFFFFFFF / n) * n;
    const u = new Uint32Array(1);
    do { crypto.getRandomValues(u); } while (u[0] >= max);
    return u[0] % n;
  }

  function cap(w) { return w.charAt(0).toUpperCase() + w.slice(1); }

  function entropyBits() {
    const words = parseInt($('words').value, 10);
    let bits = words * 8;
    if ($('digit').checked) bits += 6.6;
    if ($('symbol').checked) bits += 6;
    return Math.round(bits);
  }

  function generateOne() {
    const n = parseInt($('words').value, 10);
    const sep = $('sep').value;
    const upper = $('upper').checked;
    const chosen = [];
    for (let i = 0; i < n; i++) chosen.push(WORDS[randInt(WORDS.length)]);
    let phrase;
    if (sep === 'camel') {
      phrase = chosen.map((w, i) => (i === 0 && !upper ? w : cap(w))).join('');
    } else {
      phrase = chosen.map(w => (upper ? cap(w) : w)).join(sep);
    }
    if ($('digit').checked) phrase += String(randInt(100)).padStart(2, '0');
    if ($('symbol').checked) {
      const syms = '!@#$%^&*';
      const s = syms[randInt(syms.length)];
      const at = randInt(phrase.length + 1);
      phrase = phrase.slice(0, at) + s + phrase.slice(at);
    }
    return phrase;
  }

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function run() {
    const count = parseInt($('count').value, 10);
    if (isNaN(count) || count < 1 || count > 10) {
      $('err-out').textContent = 'Passphrases must be a number between 1 and 10.';
      $('err-section').style.display = 'block';
      return;
    }
    $('err-section').style.display = 'none';
    const bits = entropyBits();
    $('entropy').textContent = '≈ ' + bits + ' bits of entropy';
    const rows = [];
    for (let i = 0; i < count; i++) {
      const phrase = generateOne();
      rows.push(
        '<div class="pass-row">' +
        '<code>' + esc(phrase) + '</code>' +
        '<button class="ghost copy-btn" data-p="' + i + '">Copy</button>' +
        '</div>'
      );
    }
    $('out').innerHTML = rows.join('');
    $('gen').textContent = 'Regenerate';
  }

  $('gen').addEventListener('click', run);

  $('out').addEventListener('click', async e => {
    const btn = e.target.closest('.copy-btn');
    if (!btn) return;
    const row = btn.closest('.pass-row');
    const code = row.querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
    } catch {}
  });

  for (const id of ['words', 'sep', 'digit', 'symbol', 'upper']) {
    $(id).addEventListener('change', () => {
      $('entropy').textContent = '≈ ' + entropyBits() + ' bits of entropy';
    });
  }

  run();
})();
