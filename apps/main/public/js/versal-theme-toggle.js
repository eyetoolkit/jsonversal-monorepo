  (function(){
    // BaseLayout owns the theme. This button only asks the single owner to
    // flip it — no second bootstrap, no theme attribute on the body element.
    var btn=document.getElementById('vTheme');
    if(btn){btn.addEventListener('click',function(){
      var api=window.__versalTheme;
      if(api) api.set(api.current()==='dark' ? 'light' : 'dark');
    });}
  })();
