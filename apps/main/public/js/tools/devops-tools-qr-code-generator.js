(function(){
  var $ = function(id){ return document.getElementById(id); };

  function updateFields(){
    var t = $('qr-type').value;
    $('wifi-fields').style.display = t==='wifi'?'block':'none';
    $('vcard-fields').style.display = t==='vcard'?'block':'none';
    $('qr-input').style.display = (t==='wifi'||t==='vcard')?'none':'block';
    if(t==='wifi') $('qr-input').placeholder = 'Hidden (SSID entered in options above)';
    else if(t==='vcard') $('qr-input').placeholder = 'Hidden (contact details entered below)';
    else $('qr-input').placeholder = 'Enter text or URL here...';
  }

  function buildContent(){
    var t = $('qr-type').value;
    if(t==='wifi'){
      var ssid = $('wifi-ssid').value || 'MyNetwork';
      var pw = $('wifi-password').value;
      var hidden = $('wifi-hidden').checked;
      var ht = hidden ? 'H' : 'N';
      var esc = function(s){ return s.replace(/([\\;,\:\"])/g, '\\$1'); };
      return 'WIFI:T:WPA;S:'+esc(ssid)+';P:'+esc(pw)+';H:'+ht+';';
    }
    if(t==='vcard'){
      var n = $('vc-name').value, tel = $('vc-tel').value, em = $('vc-email').value;
      return 'BEGIN:VCARD\nVERSION:3.0\nFN:'+n+'\nTEL:'+tel+'\nEMAIL:'+em+'\nEND:VCARD';
    }
    return $('qr-input').value;
  }

  function generate(){
    var content = buildContent();
    if(!content.trim()){ showToast('Enter some content first.'); return; }
    var size = parseInt($('qr-size').value);
    var ec = $('qr-ec').value;
    var fg = $('qr-fg').value;
    var bg = $('qr-bg').value;
    // qrcode-generator library expects EC levels as {L:1, M:0, Q:3, H:2}
    // (NOT sequential 0..3). Previously we sent 0/1/2/3 which mapped to
    // y[0..3] = undefined and threw "bad rs block" silently.
    var ecLevel = {'L':1, 'M':0, 'Q':3, 'H':2}[ec];

    try {
      var typeNumber = 0; // auto
      var qr = qrcode(typeNumber, ecLevel);
      qr.addData(content);
      qr.make();
      var moduleCount = qr.getModuleCount();
      var cellSize = Math.floor(size / moduleCount);

      $('qr-canvas').width = size;
      $('qr-canvas').height = size;
      var ctx = $('qr-canvas').getContext('2d');
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = fg;
      for(var r=0;r<moduleCount;r++){
        for(var c=0;c<moduleCount;c++){
          if(qr.isDark(r,c)){
            ctx.fillRect(c*cellSize, r*cellSize, cellSize, cellSize);
          }
        }
      }
      $('qr-meta').textContent = content.length + ' chars \u00b7 ' + moduleCount + '\u00d7' + moduleCount + ' modules \u00b7 EC level ' + ec + ' \u00b7 ' + Math.round(size) + '\u00d7' + Math.round(size) + 'px';
      $('qr-output').style.display = 'block';
    } catch(e){
      showToast('Error: ' + e.message);
    }
  }

  $('qr-type').addEventListener('change', updateFields);
  $('generate-btn').addEventListener('click', generate);
  $('clear-btn').addEventListener('click', function(){
    $('qr-input').value = '';
    $('wifi-ssid').value=''; $('wifi-password').value=''; $('wifi-hidden').checked=false;
    $('vc-name').value=''; $('vc-tel').value=''; $('vc-email').value='';
    $('qr-output').style.display = 'none';
  });

  $('download-png').addEventListener('click', function(){
    var a = document.createElement('a');
    a.download = 'qrcode.png';
    a.href = $('qr-canvas').toDataURL('image/png');
    a.click();
  });

  $('download-svg').addEventListener('click', function(){
    var size = parseInt($('qr-size').value);
    var moduleCount = $('qr-canvas').toDataURL ? 21 : 21;
    var cellSize = Math.floor(size / 21);
    var fg = $('qr-fg').value;
    var bg = $('qr-bg').value;
    var ctx = $('qr-canvas').getContext('2d');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'">';
    svg += '<rect width="'+size+'" height="'+size+'" fill="'+bg+'"/>';
    var imgData = ctx.getImageData(0, 0, size, size);
    var sz = Math.round(size / 21);
    for(var r=0;r<21;r++){
      for(var c=0;c<21;c++){
        var x = c*sz, y = r*sz;
        var idx = (Math.floor(y)*size + Math.floor(x))*4;
        if(imgData.data[idx] < 128){
          svg += '<rect x="'+x+' y="'+y+' width="'+sz+' height="'+sz+' fill="'+fg+'"/>';
        }
      }
    }
    svg += '</svg>';
    var blob = new Blob([svg], {type:'image/svg+xml'});
    var a = document.createElement('a');
    a.download = 'qrcode.svg';
    a.href = URL.createObjectURL(blob);
    a.click();
  });

  $('copy-btn').addEventListener('click', function(){
    $('qr-canvas').toBlob(function(blob){
      if(navigator.clipboard && navigator.clipboard.write){
        navigator.clipboard.write([new ClipboardItem({'image/png': blob})]).then(function(){
          showToast('QR code copied to clipboard!');
        }).catch(function(){ showToast('Copy failed \u2014 try downloading instead.'); });
      } else {
        showToast('Copy not supported in this browser.');
      }
    });
  });
})();
