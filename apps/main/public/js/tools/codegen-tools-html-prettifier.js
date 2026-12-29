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
    try{
      if(mode==='minify'){
        out=minifyHTML(src);
      }else{
        var pad=indent==='tab'? '\t': ' '.repeat(parseInt(indent));
        out=beautifyHTML(src,pad);
      }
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
  var VOID=['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'];
  function isVoid(tag){return VOID.indexOf(tag.toLowerCase())!==-1}
  function beautifyHTML(src,pad){
    var buf=[],depth=0;
    var inTag=false,inClose=false,inAttr=false,bufTag='',bufAttr='',inComment=false,inCdata=false;
    var ch,next,tag;
    var lines=[];
    var currentLine='';
    function flushLine(){
      if(currentLine.trim()){
        lines.push(pad.repeat(depth)+currentLine.trim());
      }
      currentLine='';
    }
    var i=0;
    while(i<src.length){
      ch=src[i];
      if(ch==='<'){
        if(src[i+1]==='!'&&src[i+2]==='-'&&src[i+3]==='-'){
          flushLine();
          var end=src.indexOf('-->',i+4);
          if(end!==-1){lines.push(pad.repeat(depth)+src.slice(i,end+3));i=end+3}else{i++}
          continue;
        }
        if(src[i+1]==='!'){
          flushLine();
          var cdend=src.indexOf(']]>',i);
          if(cdend!==-1){lines.push(pad.repeat(depth)+src.slice(i,cdend+3));i=cdend+3}else{i++}
          continue;
        }
        if(src[i+1]==='/'){
          flushLine();
          var closeEnd=src.indexOf('>',i);
          var closeTag=src.slice(i+2,closeEnd).trim().split(/\s/)[0];
          depth=Math.max(0,depth-1);
          lines.push(pad.repeat(depth)+src.slice(i,closeEnd+1));
          i=closeEnd+1;
          continue;
        }
        flushLine();
        var tagEnd=src.indexOf('>',i);
        if(tagEnd===-1){i++;continue}
        tag=src.slice(i+1,tagEnd).trim().split(/\s/)[0].toLowerCase();
        if(!isVoid(tag))depth++;
        lines.push(pad.repeat(depth-1)+src.slice(i,tagEnd+1));
        i=tagEnd+1;
        continue;
      }
      currentLine+=ch;
      i++;
    }
    flushLine();
    return lines.join('\n');
  }
  function minifyHTML(src){
    return src
      .replace(/<!--[\s\S]*?-->/g,'')
      .replace(/>\s+</g,'><')
      .replace(/\s{2,}/g,' ')
      .trim();
  }
  $('run').addEventListener('click',run);
  $('mode').addEventListener('change',run);
  $('indent').addEventListener('change',run);
  $('sample').addEventListener('click',function(){
    $('input').value='<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <title>Example</title>\n  <style>\n    body { margin:0; font-family:sans-serif; }\n  </style>\n</head>\n<body>\n  <!-- Header -->\n  <header>\n    <h1>Hello World</h1>\n    <p>This is a paragraph.</p>\n  </header>\n</body>\n</html>';
    run();
  });
  $('copy-out').addEventListener('click',function(){
    navigator.clipboard.writeText($('output').textContent).then(function(){flash($('copy-out'),'Copy')});
  });
})();
