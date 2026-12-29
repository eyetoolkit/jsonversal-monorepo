      (function () {
        document.addEventListener('keydown', function (e) {
          // Ctrl/Cmd + Enter —— 在工具页触发"主操作"按钮
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            var target = document.querySelector('[data-primary-action]');
            if (target) {
              e.preventDefault();
              target.click();
              return;
            }
            // 没标记 data-primary-action 时，自动找 .primary 按钮
            var btn = document.querySelector('button.primary, button[class*="primary"]:not(.ghost):not(.icon-btn)');
            if (btn) { e.preventDefault(); btn.click(); }
          }
          // "/" —— 快速聚焦搜索（不在 input/textarea 内时）
          if (e.key === '/' && !/^(input|textarea|select)$/i.test(e.target.tagName)) {
            var searchBtn = document.getElementById('open-search');
            if (searchBtn) { e.preventDefault(); searchBtn.click(); }
          }
          // Esc —— 关闭搜索 Modal（如果开着）—— SearchModal 自己已经处理
        });
      })();

      if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('/sw.js', { scope: '/' })
            .then(function (reg) {
              // 检查 SW 更新
              reg.addEventListener('updatefound', function () {
                var sw = reg.installing;
                sw.addEventListener('statechange', function () {
                  if (sw.state === 'activated' && navigator.serviceWorker.controller) {
                    // 新 SW 激活，提示用户刷新（轻微延迟避免抢占）
                    setTimeout(function () {
                      if (window.showToast) {
                        window.showToast('New version available — refresh to update.', { type: 'info', duration: 5000 });
                      }
                    }, 800);
                  }
                });
              });
            })
            .catch(function (e) { /* 静默失败，不影响主流程 */ });
        });
      }

    (function () {
      var DEFAULT_DURATION = 2800;
      var MAX_TOASTS = 3;

      function ensureContainer() {
        var c = document.getElementById('toast-container');
        if (!c) {
          c = document.createElement('div');
          c.id = 'toast-container';
          c.setAttribute('role', 'region');
          c.setAttribute('aria-live', 'polite');
          c.setAttribute('aria-label', 'Notifications');
          document.body.appendChild(c);
        }
        return c;
      }

      function showToast(message, opts) {
        opts = opts || {};
        var type = opts.type || 'error';
        var duration = opts.duration !== undefined ? opts.duration : DEFAULT_DURATION;

        var container = ensureContainer();

        // 限制同时显示的 toast 数量
        while (container.children.length >= MAX_TOASTS) {
          container.removeChild(container.firstChild);
        }

        var toast = document.createElement('div');
        toast.className = 'toast toast-' + type;
        toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
        toast.textContent = message;

        var close = document.createElement('button');
        close.className = 'toast-close';
        close.setAttribute('aria-label', 'Dismiss notification');
        close.innerHTML = '&times;';
        close.addEventListener('click', function () { dismiss(toast); });
        toast.appendChild(close);

        container.appendChild(toast);

        // 触发进入动画
        requestAnimationFrame(function () {
          toast.classList.add('toast-in');
        });

        var timer = setTimeout(function () { dismiss(toast); }, duration);
        toast.addEventListener('mouseenter', function () { clearTimeout(timer); });
        toast.addEventListener('mouseleave', function () {
          timer = setTimeout(function () { dismiss(toast); }, 1500);
        });
      }

      function dismiss(toast) {
        if (!toast.parentNode || toast.classList.contains('toast-out')) return;
        toast.classList.add('toast-out');
        setTimeout(function () {
          if (toast.parentNode) toast.parentNode.removeChild(toast);
        }, 220);
      }

      window.showToast = showToast;
    })();

      (function () {
        try {
          var p = new Image(1, 1);
          p.referrerPolicy = 'no-referrer';
          p.src = '/__uv?t=' + Date.now();
        } catch (e) {}
      })();
