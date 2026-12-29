(function(){
  var btn=document.getElementById('vTheme');
  if(btn){btn.addEventListener('click',function(){var api=window.__versalTheme;if(api)api.set(api.current()==='dark'?'light':'dark');});}
  var T={
    node:["# Dependencies","/node_modules","/pnp.*.js","","# Build output","/build","/dist","/.next","/.out","","# Logs","npm-debug.log*","yarn-debug.log*","yarn-error.log*","pnpm-debug.log*","","# Env",".env",".env.local",".env.*.local",""],
    python:["# Byte-compiled","__pycache__/","*.py[cod]","*$py.class","","# Virtual env",".venv/","venv/","env/",""],
    go:["# Binaries","/bin/","*.exe","*.dll","*.so","*.dylib","","# Test binary","*.test","*.out",""],
    rust:["/target/",".idea/",""],
    java:["*.class","*.log","hs_err_pid*",".idea/",".vscode/","target/",""],
    macos:[".DS_Store",".AppleDouble",".LSOverride","._*",""],
    windows:["Thumbs.db","ehthumbs.db","Desktop.ini","$RECYCLE.BIN/",""],
    vscode:[".vscode/*","!.vscode/settings.json","!.vscode/tasks.json","!.vscode/launch.json",""],
    terraform:[".terraform/","*.tfstate","*.tfstate.backup",".terraform.tfstate.lock.info",""]
  };
  var stack=document.getElementById('stack'),out=document.getElementById('out');
  function recalc(){ out.value=(T[stack.value]||[]).join('\n'); }
  stack.addEventListener('change',recalc); recalc();
})();
