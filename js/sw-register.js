/* =====================================================================
   한글 Studio — Service Worker 註冊與 App 內更新提示橫幅
   ===================================================================== */
(function () {
  'use strict';

  let swReg = null;
  let reloadingForUpdate = false;

  function showUpdateBar() {
    let bar = document.getElementById('updateBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'updateBar';
      bar.className = 'update-bar';
      bar.innerHTML = '<span>🎉 有新版本！</span><button id="updateNow" type="button">立即更新</button>';
      document.body.appendChild(bar);
    }
    bar.classList.add('show');
    document.getElementById('updateNow').onclick = () => {
      document.getElementById('updateNow').textContent = '更新中…';
      if (swReg && swReg.waiting) swReg.waiting.postMessage({ type: 'SKIP_WAITING' });
      else window.location.reload();
    };
  }

  function setupUpdateDetection(reg) {
    swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) showUpdateBar();
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpdateBar();
      });
    });
  }

  async function checkForUpdate() {
    const btn = document.getElementById('checkUpdate');
    if (!swReg) {
      window.location.reload();
      return;
    }
    if (btn) btn.textContent = '🔄 檢查中…';
    try {
      await swReg.update();
      setTimeout(() => {
        if (swReg.waiting || swReg.installing) {
          showUpdateBar();
          if (btn) btn.textContent = '🔄 檢查更新';
        } else if (btn) {
          btn.textContent = '✅ 已是最新';
          setTimeout(() => { btn.textContent = '🔄 檢查更新'; }, 2000);
        }
      }, 1200);
    } catch (_) {
      if (btn) btn.textContent = '🔄 檢查更新';
    }
  }

  if ('serviceWorker' in navigator) {
    let hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) {
        // 初次安裝接管時不重載，避免打斷剛打開頁面正在學習的使用者
        hadController = true;
        return;
      }
      if (reloadingForUpdate) return;
      reloadingForUpdate = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js')
        .then(reg => {
          setupUpdateDetection(reg);
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') reg.update().catch(() => {});
          });
        })
        .catch(() => {});

      const btn = document.getElementById('checkUpdate');
      if (btn) btn.onclick = checkForUpdate;
    });
  }
}());
