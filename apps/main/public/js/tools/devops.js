      (function () {
        var KEY = 'versal-theme', root = document.documentElement;
        function sys(){ return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; }
        function stored(){ try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch (e) { return null; } }
        function paint(t){ root.setAttribute('data-theme', t); }
        paint(stored() || sys());
        window.__versalTheme = {
          key: KEY,
          current: function(){ return root.getAttribute('data-theme') || 'dark'; },
          set: function(t){ paint(t); try { localStorage.setItem(KEY, t); } catch (e) {} },
          reset: function(){ try { localStorage.removeItem(KEY); } catch (e) {} paint(sys()); }
        };
        if (window.matchMedia) {
          var mq = window.matchMedia('(prefers-color-scheme: light)');
          var onChange = function(){ if (!stored()) paint(sys()); };
          if (mq.addEventListener) mq.addEventListener('change', onChange);
          else if (mq.addListener) mq.addListener(onChange);
        }
      })();
