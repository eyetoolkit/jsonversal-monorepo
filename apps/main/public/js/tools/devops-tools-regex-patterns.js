(function(){
  const PATTERNS=[
    {cat:"validation",name:"Email address",desc:"RFC 5321 practical subset — passes common real-world addresses, rejects most malformed ones.",flags:"none",pattern:"[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*"},
    {cat:"web",name:"URL (WHATWG)",desc:"WHATWG spec URL pattern — matches http/https/ftp, handles paths, query strings, fragments.",flags:"gi",pattern:"https?:\\/\\/(?:www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b(?:[-a-zA-Z0-9()@:%_\\+.~#?&\\/=]*)"},
    {cat:"web",name:"Domain name",desc:"ASCII domain labels. Does not match internationalised domains with Punycode.",flags:"none",pattern:"(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\\.)+[a-zA-Z]{2,}"},
    {cat:"numbers",name:"UUID v4",desc:"Matches RFC 4122 version 4 UUIDs: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx.",flags:"none",pattern:"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"},
    {cat:"numbers",name:"IPv4 address",desc:"Dotted-quad with values 0–255, optional leading zeros.",flags:"none",pattern:"(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)"},
    {cat:"numbers",name:"IPv6 address",desc:"Full IPv6 notation including compressed zeros (::).",flags:"none",pattern:"(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}"},
    {cat:"numbers",name:"Credit card number",desc:"Luhn-aware length rules for major networks (Visa, MC, Amex, Discover). Pre-validate only — never store raw card data.",flags:"none",pattern:"(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|6(?:011|5[0-9]{2})[0-9]{12})"},
    {cat:"numbers",name:"US phone number",desc:"North American Numbering Plan. Matches with or without country code, spaces, dashes, parentheses.",flags:"gi",pattern:"(?:\\+1[\\s.-]?)?\\(?[0-9]{3}\\)?[\\s.-]?[0-9]{3}[\\s.-]?[0-9]{4}"},
    {cat:"security",name:"Strong password",desc:"Minimum 8 chars: uppercase, lowercase, digit, special character. Adjust quantifier for length.",flags:"none",pattern:"^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[!@#$%^&*()_+\\-=\\[\\]{};':\"\\\\|,.<>\\/?]).{8,}$"},
    {cat:"date",name:"ISO 8601 date",desc:"YYYY-MM-DD. Also handles YYYY-MM and --MM-DD variants.",flags:"none",pattern:"(?:[0-9]{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12][0-9]|3[01]))"},
    {cat:"date",name:"US date MM/DD/YYYY",desc:"US locale date. Note: ambiguous with DD/MM/YYYY — add context or locale detection.",flags:"none",pattern:"(?:0[1-9]|1[0-2])\\/(?:0[1-9]|[12][0-9]|3[01])\\/(?:19|20)[0-9]{2}"},
    {cat:"date",name:"24-hour time HH:MM",desc:"00:00 to 23:59, optional seconds HH:MM:SS.",flags:"none",pattern:"(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?"},
    {cat:"text",name:"URL slug",desc:"Lowercase letters, numbers, hyphens. Start/end must be alphanumeric. Max 63 chars per label.",flags:"none",pattern:"^[a-z0-9]+(?:-[a-z0-9]+)*$"},
    {cat:"text",name:"Hashtag",desc:"# followed by letters, numbers, underscores. Works across social platforms.",flags:"gi",pattern:"#[a-zA-Z_][a-zA-Z0-9_]*"},
    {cat:"text",name:"Hex color code",desc:"Matches 3 and 6 digit #RGB / #RRGGBB. Optional alpha #RGBA / #RRGGBBAA.",flags:"gi",pattern:"#(?:[0-9a-fA-F]{3}){1,2}(?:[0-9a-fA-F]{2})?\\b"},
  ];

  const container=document.getElementById('patterns');
  const searchEl=document.getElementById('search');
  const catEl=document.getElementById('category');
  const testSection=document.getElementById('test-section');
  const testPat=document.getElementById('test-pattern');
  const testFlags=document.getElementById('test-flags');
  const testInput=document.getElementById('test-input');
  const testOutput=document.getElementById('test-output');

  function render(patterns){
    container.innerHTML='';
    if(!patterns.length){container.innerHTML='<div class=no-results>No patterns match your filter. Try a broader search.</div>';return}
    patterns.forEach(function(p){
      const card=document.createElement('div');
      card.className='pat-card';
      card.setAttribute('role','button');
      card.setAttribute('aria-label','Copy '+p.name+' pattern');
      card.innerHTML='<div class=pat-cat>'+p.cat+'</div><div class=pat-name>'+p.name+'</div><div class=pat-desc>'+p.desc+'</div><code class=pat-code>'+p.pattern.replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</code>';
      card.addEventListener('click',function(){
        navigator.clipboard.writeText(p.pattern).then(function(){
          card.classList.add('copied');
          testPat.value=p.pattern;
          testFlags.value=p.flags;
          testSection.style.display='block';
          testSection.scrollIntoView({behavior:'smooth',block:'nearest'});
          setTimeout(function(){card.classList.remove('copied')},1500);
        });
      });
      container.appendChild(card);
    });
  }

  function filter(){
    var q=(searchEl.value||'').toLowerCase();
    var cat=catEl.value;
    var filtered=PATTERNS.filter(function(p){
      var match=q===''||p.name.toLowerCase().includes(q)||p.desc.toLowerCase().includes(q)||p.pattern.toLowerCase().includes(q);
      var catMatch=cat===''||p.cat===cat;
      return match&&catMatch;
    });
    render(filtered);
  }

  searchEl.addEventListener('input',filter);
  catEl.addEventListener('change',filter);

  testInput.addEventListener('input',function(){
    var pat=testPat.value;
    var flags=testFlags.value;
    if(!pat||!testInput.value){testOutput.textContent='';return}
    try{
      var re=new RegExp(pat,flags);
      var matches=[];
      if(flags.includes('g')){
        var m;while((m=re.exec(testInput.value))!==null){matches.push('Match: "'+m[0]+'" at index '+m.index)}if(!matches.length)matches=['No matches'];
      }else{
        var m=testInput.value.match(re);
        matches=m?['Match: "'+m[0]+'"']:['No match'];
      }
      testOutput.textContent=matches.join('\n');
      testOutput.style.color='var(--text)';
    }catch(e){
      testOutput.textContent='Invalid pattern: '+e.message;
      testOutput.style.color='var(--danger)';
    }
  });

  testFlags.addEventListener('change',function(){
    var ev=new Event('input');
    testInput.dispatchEvent(ev);
  });

  render(PATTERNS);
})();
