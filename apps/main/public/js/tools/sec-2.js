(function(){
  var btn=document.getElementById('vTheme');
  if(btn){btn.addEventListener('click',function(){var api=window.__versalTheme;if(api)api.set(api.current()==='dark'?'light':'dark');});}
  var inp=document.getElementById('inp'),out=document.getElementById('out');
  async function recalc(){
    var d=new TextEncoder().encode(inp.value);
    var h=await crypto.subtle.digest('SHA-256',d);
    out.value=Array.from(new Uint8Array(h)).map(function(b){return b.toString(16).padStart(2,'0')}).join('');
  }
  inp.addEventListener('input',recalc); recalc();
})();
