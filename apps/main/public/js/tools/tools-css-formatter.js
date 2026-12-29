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
    var indent=$('indent').value;
    var out;
    if(mode==='minify'){
      out=minifyCSS(src);
    }else{
      var size=indent==='tab'? '\t': parseInt(indent);
      out=beautifyCSS(src,size);
    }
    var inBytes=enc(src),outBytes=enc(out);
    var ratio=inBytes>0?((1-outBytes/inBytes)*100).toFixed(1):0;
    $('stats').textContent='Input '+inBytes+' bytes → Output '+outBytes+' bytes ('+ratio+'% smaller)';
    $('output').textContent=out;
    $('out-section').style.display='block';
  }
  function minifyCSS(src){
    return src
      .replace(/\/\*[\s\S]*?\*\//g,'')
      .replace(/\/\/[^\n]*/g,'')
      .replace(/\s*([{}:;,>+~])\s*/g,'$1')
      .replace(/([{:;,}>=<+~])s+/g,'$1 ')
      .replace(/([a-z0-9\)\]])\s+/gi,'$1 ')
      .replace(/;\}/g,'}')
      .replace(/0px/g,'0')
      .replace(/ 0 0 0 0/g,'0')
      .replace(/0em/g,'0')
      .replace(/0%/g,'0')
      .replace(/([0-9]) 0px/g,'$1px')
      .replace(/[\n\r\t]+/g,' ')
      .replace(/ +/g,' ')
      .trim();
  }
  function beautifyCSS(src,indent){
    var pad=typeof indent==='number'? ' '.repeat(indent):'\t';
    var out=[],depth=0;
    var lines=src.replace(/\/\*[\s\S]*?\*\//g,'').split('{');
    for(var i=0;i<lines.length;i++){
      var line=lines[i].trim();
      if(!line)continue;
      if(line.indexOf('}')!==-1){
        depth=Math.max(0,depth-1);
        out.push(pad.repeat(depth)+line.replace(/}/g,function(m){return '\n'+pad.repeat(depth-1)+m}));
      }else{
        out.push(pad.repeat(depth)+line+'{');
        depth++;
      }
    }
    return out.join('\n').replace(/[ \t]+$/gm,'');
  }
  $('run').addEventListener('click',run);
  $('mode').addEventListener('change',run);
  $('indent').addEventListener('change',run);
  $('sample').addEventListener('click',function(){
    $('input').value='/* Main stylesheet */\n.header{color:#fff;background:linear-gradient(135deg,#4f46e5,#7c3aed);padding:20px 0 0 0;margin-bottom:32px;border-radius:0 0 16px 16px}\n.header h1,.header p{margin:0 0 0 24px}\n.header h1{font-size:2rem;font-weight:800;letter-spacing:-.02em}\n/* Responsive */\n@media(max-width:640px){.header{padding:16px 0 0 0}\n.header h1{font-size:1.5rem}\n.header p{font-size:.9rem}}';
    run();
  });
  $('copy-out').addEventListener('click',function(){
    navigator.clipboard.writeText($('output').textContent).then(function(){flash($('copy-out'),'Copy')});
  });
})();
