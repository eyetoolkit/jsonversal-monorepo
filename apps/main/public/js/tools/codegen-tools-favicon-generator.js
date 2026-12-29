(function(){
  function $(id){return document.getElementById(id)}
  var SIZES=[16,32,48,64,128,180,192,512];
  var sourceImg=null;

  function flash(btn,orig){
    btn.textContent='Copied!';
    setTimeout(function(){btn.textContent=orig},1200);
  }

  $('pick').addEventListener('click',function(){$('file-input').click()});
  $('file-input').addEventListener('change',function(e){
    var f=e.target.files[0];
    if(!f)return;
    $('file-name').textContent=f.name;
    var reader=new FileReader();
    reader.onload=function(ev){loadImg(ev.target.result)};
    reader.readAsDataURL(f);
  });

  $('load-url').addEventListener('click',function(){
    var url=$('img-url').value.trim();
    if(!url){return}
    $('file-name').textContent=url.split('/').pop();
    loadImg(url);
  });

  function loadImg(src){
    var img=new Image();
    img.onload=function(){
      sourceImg=img;
      $('preview-img').src=src;
      $('preview-wrap').style.display='block';
      $('canvas-wrap').style.display='block';
    };
    img.onerror=function(){$('file-name').textContent='Failed to load image'};
    img.src=src;
  }

  $('generate').addEventListener('click',function(){
    if(!sourceImg){return}
    var grid=$('dl-grid');
    grid.innerHTML='';
    var pngBlobs=[];
    var canvas=document.createElement('canvas');
    var ctx=canvas.getContext('2d');
    var snips=['<!-- Favicon HTML snippet -->','<link rel=icon type=image/png sizes=32x32 href=favicon-32.png>','<link rel=icon type=image/png sizes=16x16 href=favicon-16.png>','<link rel=apple-touch-icon href=apple-touch-icon.png>','<meta name=msapplication-TileImage content=mstile-150x150.png>'];
    SIZES.forEach(function(sz){
      canvas.width=sz;canvas.height=sz;
      ctx.clearRect(0,0,sz,sz);
      ctx.drawImage(sourceImg,0,0,sz,sz);
      var dataUrl=canvas.toDataURL('image/png');
      // Save blob for ICO
      canvas.toBlob(function(blob){
        pngBlobs.push({sz:sz,blob:blob,dataUrl:dataUrl});
        if(pngBlobs.length===SIZES.length){
          renderDownloads(pngBlobs,snips);
        }
      },'image/png');
      // Show preview
      var card=document.createElement('div');
      card.className='dl-card';
      card.innerHTML='<div class=sz>'+sz+'x'+sz+'</div><img src="'+dataUrl+'" alt="'+sz+'px"><a href="'+dataUrl+'" download="favicon-'+sz+'.png">PNG</a>';
      grid.appendChild(card);
    });
    // ICO download from PNG blobs
    var icoBtn=document.createElement('div');
    icoBtn.className='dl-card';
    icoBtn.innerHTML='<div class=sz>All sizes</div><div style="height:80px;display:flex;align-items:center;justify-content:center;font-size:2rem">📦</div><a id="dl-ico" href="#">ICO</a>';
    grid.appendChild(icoBtn);
    $('out-section').style.display='block';
    $('dl-ico').addEventListener('click',function(e){
      e.preventDefault();
      buildIco(pngBlobs,function(blob){
        var a=document.createElement('a');
        a.href=URL.createObjectURL(blob);
        a.download='favicon.ico';
        a.click();
      });
    });
  });

  function renderDownloads(pngBlobs,snips){
    $('html-snippet').textContent=snips.join('\n');
    $('out-section').style.display='block';
  }

  function buildIco(blobs,cb){
    var sizes=[16,32,48,64];
    var pngs=blobs.filter(function(b){return sizes.indexOf(b.sz)!==-1}).sort(function(a,b){return a.sz-b.sz});
    if(pngs.length===0){cb(new Blob());return}
    var offsets=[];
    var headerSize=6;
    var dirEntrySize=16;
    var dataOffset=headerSize+pngs.length*dirEntrySize;
    var offset=dataOffset;
    var parts=[new Uint8Array([0,0,1,0,pngs.length&0xff,0])];
    // dir entries
    pngs.forEach(function(p){
      var w=p.sz>=256?0:p.sz;
      var h=p.sz>=256?0:p.sz;
      offsets.push(offset);
      parts.push(new Uint8Array([w,h,0,0,1,0,32,0]));
      var sizeBuf=new Uint8Array(4);
      var view=new DataView(sizeBuf.buffer);
      view.setUint32(0,p.blob.size,true);
      parts.push(sizeBuf);
      var offBuf=new Uint8Array(4);
      var offView=new DataView(offBuf.buffer);
      offView.setUint32(0,offset,true);
      parts.push(offBuf);
      offset+=p.blob.size;
    });
    // PNG data
    var allParts=[];
    parts.forEach(function(p){allParts.push(p)});
    pngs.forEach(function(p){
      p.blob.arrayBuffer().then(function(buf){
        allParts.push(new Uint8Array(buf));
        if(allParts.length===1+pngs.length*5+pngs.length){
          var total=0;allParts.forEach(function(p){total+=p.byteLength});
          var out=new Uint8Array(total);
          var pos=0;allParts.forEach(function(p){out.set(p,pos);pos+=p.byteLength});
          cb(new Blob([out],{type:'image/x-icon'}));
        }
      });
    });
  }

  $('copy-snippet').addEventListener('click',function(){
    navigator.clipboard.writeText($('html-snippet').textContent).then(function(){flash($('copy-snippet'),'Copy HTML')});
  });
})();
