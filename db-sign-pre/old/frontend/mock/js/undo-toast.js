// Simple Undo toast mock implementation
(function(){
  const ROOT_ID = 'undo-toast-root';
  const DEFAULT_SECONDS = 30;

  // Configurable defaults — can be overridden via UndoToast.config
  const DEFAULT_CONFIG = {
    seconds: DEFAULT_SECONDS,
    messageTemplate: (msg)=> msg || '操作を実行しました。',
    buttonText: 'Undo',
    apiPathTemplate: '/api/orders/{orderId}/undo',
    colors: {
      btnBg: '#0b78ff',
      barStart: '#3aa0ff',
      barEnd: '#0b78ff'
    }
  };

  let runtimeConfig = Object.assign({}, DEFAULT_CONFIG);

  function createToast({message=null, orderId=null, seconds=null, options={}}){
    const cfg = Object.assign({}, runtimeConfig, options);
    const msgText = (typeof cfg.messageTemplate === 'function') ? cfg.messageTemplate(message) : (message || cfg.messageTemplate);
    const ttl = seconds || cfg.seconds || DEFAULT_SECONDS;
    const root = document.getElementById(ROOT_ID);
    if(!root) return;
    root.innerHTML = '';

    const container = document.createElement('div');
    container.className = 'undo-toast';
    container.setAttribute('role','status');

    // Apply color overrides via CSS variables
    container.style.setProperty('--undo-btn-bg', cfg.colors.btnBg);
    container.style.setProperty('--undo-bar-start', cfg.colors.barStart);
    container.style.setProperty('--undo-bar-end', cfg.colors.barEnd);

    const row = document.createElement('div'); row.className='undo-row';
    const msg = document.createElement('div'); msg.className='undo-message'; msg.textContent = message;
    const btn = document.createElement('button'); btn.className='undo-btn'; btn.textContent=cfg.buttonText || 'Undo';
    row.appendChild(msg); row.appendChild(btn);

    const progress = document.createElement('div'); progress.className='undo-progress';
    const bar = document.createElement('div'); bar.className='undo-bar';
    const timerText = document.createElement('div'); timerText.className='undo-timer'; timerText.textContent = seconds + 's';
    progress.appendChild(bar); progress.appendChild(timerText);

    container.appendChild(row); container.appendChild(progress);
    root.appendChild(container);

    // countdown
    let remaining = ttl;
    const total = ttl;
    const interval = setInterval(()=>{
      remaining -= 1;
      if(remaining < 0){
        clearInterval(interval);
        root.innerHTML = '';
        return;
      }
      const pct = Math.max(6, (remaining/total)*100);
      bar.style.width = pct + '%';
      timerText.textContent = '残り ' + remaining + 's';
    },1000);

    // Undo click
    btn.addEventListener('click',()=>{
      clearInterval(interval);
      root.innerHTML = '';
      triggerUndo(orderId, cfg.apiPathTemplate).then(()=>{
        alert('取り消しが正常に完了しました (mock)');
      }).catch(()=>{
        alert('取り消しに失敗しました。Opsへエスカレーションしてください (mock)');
      });
    });
  }

  async function triggerUndo(orderId, apiPathTemplate){
    if(!orderId) return Promise.resolve();
    const path = (apiPathTemplate || DEFAULT_CONFIG.apiPathTemplate).replace('{orderId}', encodeURIComponent(orderId));
    return fetch(path,{method:'POST'})
      .then(r=>{ if(!r.ok) return Promise.reject(); return r.json(); });
  }

  // Expose helper
  window.UndoToast = {
    show: createToast,
    configure: (cfg)=>{ runtimeConfig = Object.assign({}, runtimeConfig, cfg); },
    resetConfig: ()=>{ runtimeConfig = Object.assign({}, DEFAULT_CONFIG); }
  };
})();
