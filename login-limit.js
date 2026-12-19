// Display only. The server checks the account and enforces the deadline.
(() => {
  const node = document.getElementById('loginStatus') || document.getElementById('loginMessage');
  if (!node) return;
  const identity = document.getElementById('loginStatus') ? null :
    document.getElementById('club') || document.getElementById('studentId');
  const time = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', hourCycle: 'h23', hour:'2-digit', minute:'2-digit', second:'2-digit'
  });
  let timer, current;
  function clear() {
    clearTimeout(timer);
    if (current && node.contains(current)) {
      node.replaceChildren();
      node.classList.remove('error');
    }
    current = null;
  }
  identity?.addEventListener('input', clear);
  identity?.addEventListener('change', clear);
  window.festivalLoginTimer = {
    blocked: () => !!current && node.contains(current) && current.dataset?.locked === 'yes',
    show(error) {
      clear();
      const until = error?.lockUntil;
      if (!Number.isSafeInteger(until) || !Number.isSafeInteger(error.serverTime)) {
        if (/남은 시도/.test(error?.message || '')) current = node.firstChild;
        return;
      }
      const offset = error.serverTime - Date.now();
      const skew = Math.abs(offset) > 10000 ? offset : 0;
      const line = document.createElement('span');
      const remaining = document.createElement('span');
      remaining.setAttribute('aria-hidden','true');
      line.dataset.locked = 'yes';
      line.style.cssText = 'display:block;font-variant-numeric:tabular-nums;word-break:keep-all';
      line.append(remaining, '한국 시간 ' + time.format(Math.ceil(until/1000)*1000) + ' 해제');
      node.append(line);
      current = line;
      function tick() {
        if (!node.contains(line)) return;
        const ms = until - (Date.now() + skew);
        if (ms <= 0) {
          node.textContent = '로그인 제한이 해제됐습니다. 다시 시도해 주세요.';
          node.classList.remove('error');
          current = node.firstChild;
          return;
        }
        const seconds = Math.ceil(ms/1000);
        remaining.textContent = Math.floor(seconds/60) + '분 ' + String(seconds%60).padStart(2,'0') + '초 남음 · ';
        timer = setTimeout(tick, (ms-1)%1000+1);
      }
      tick();
    }
  };
})();
