      (function () {
        try {
          var p = new Image(1, 1);
          p.referrerPolicy = 'no-referrer';
          p.src = '/__uv?t=' + Date.now();
        } catch (e) {}
      })();
