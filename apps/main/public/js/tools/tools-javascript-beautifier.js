(function(){
  function $(id){return document.getElementById(id)}
  function enc(s){return new TextEncoder().encode(s).length}
  function flash(btn,orig){
    btn.textContent='Copied!';
    setTimeout(function(){btn.textContent=orig},1200);
  }
  function run(){
    var src=$('input').value;
    if(!src){return}
    var mode=$('mode').value;
    var out;
    try{
      if(mode==='minify'){out=minifyJS(src);}
      else{out=beautifyJS(src,$('indent').value==='tab'? '\t': parseInt($('indent').value));}
      var inB=enc(src),outB=enc(out);
      var ratio=inB>0?((1-outB/inB)*100).toFixed(1):0;
      $('stats').textContent='Input '+inB+' bytes → Output '+outB+' bytes ('+ratio+'% smaller)';
      $('output').textContent=out;
      $('out-section').style.display='block';
      $('err-section').style.display='none';
    }catch(e){
      $('err-out').textContent=e.message||String(e);
      $('err-section').style.display='block';
      $('out-section').style.display='none';
    }
  }
  function minifyJS(src){
    return src
      .replace(/\/\*[\s\S]*?\*\//g,'')
      .replace(/\/\/[^\n]*/g,'')
      .replace(/\s*([{}:;,=>!<>&|\[\]=+*/%^~])\s*/g,'$1')
      .replace(/([a-z0-9\)'"}\]])\s+/gi,'$1 ')
      .replace(/([a-z0-9(='"{\[])\s*([a-z0-9_$])/gi,'$1$2')
      .replace(/;}/g,'}')
      .replace(/[\n\r\t]+/g,' ')
      .replace(/ +/g,' ')
      .trim();
  }
  function beautifyJS(src,indent){
    var pad=typeof indent==='number'? ' '.repeat(indent):'\t';
    var out=[],indentLevel=0;
    var inStr=false,ch,next;
    for(var i=0;i<src.length;i++){
      ch=src[i];
      if((ch==='"'||ch==="'"||ch==='`')&&src[i-1]!=='\\'){
        inStr=!inStr;
      }
      if(!inStr&&ch==='{'){
        indentLevel++;
      }else if(!inStr&&ch==='}'){
        indentLevel=Math.max(0,indentLevel-1);
      }
      if(!inStr&&ch==='\n'){
        out.push('\n'+pad.repeat(indentLevel));
        while(src[i+1]===' '||src[i+1]==='\t')i++;
        continue;
      }
      if(inStr||ch!=='\n')out.push(ch);
    }
    return out.join('').trim();
  }
  $('run').addEventListener('click',run);
  $('mode').addEventListener('change',run);
  $('indent').addEventListener('change',run);
  $('sample').addEventListener('click',function(){
    $('input').value=[
      '// Fetch and display user data',
      'async function loadUser(id) {',
      '  const response = await fetch(`/api/users/${id}`);',
      '  const data = await response.json();',
      '  return { name: data.name, email: data.email };',
      '}',
      '',
      'document.getElementById("load").addEventListener("click", function() {',
      '  const id = document.getElementById("userId").value;',
      '  loadUser(id).then(user => {',
      '    console.log("User loaded:", user);',
      '  });',
      '});'
    ].join('\n');
    run();
  });
  $('copy-out').addEventListener('click',function(){
    navigator.clipboard.writeText($('output').textContent).then(function(){flash($('copy-out'),'Copy')});
  });
})();
