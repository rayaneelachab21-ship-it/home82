(function () {
  'use strict';

  const CURRENCIES = [
    { key: 'bundle',  name: 'Bundle Note', value: 500, icon: 'icon-bundle' },
    { key: 'fourlar', name: 'Fourlar Cash', value: 1,   icon: 'icon-fourlar' },
    { key: 'rolls',   name: 'Rolls Cash',  value: 5,   icon: 'icon-rolls' }
  ];
  const STORAGE_KEY = 'cashCounter.quantities.v1';
  const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const num = new Intl.NumberFormat('en-US');

  const grid = document.getElementById('grid');
  const resetBtn = document.getElementById('resetBtn');
  const modal = document.getElementById('modal');
  const cancelBtn = document.getElementById('cancelReset');
  const confirmBtn = document.getElementById('confirmReset');
  const loader = document.getElementById('loader');

  /* ---------- State & persistence ---------- */
  const state = {};
  CURRENCIES.forEach(c => { state[c.key] = 0; });
  state.percent = 0;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      CURRENCIES.forEach(c => {
        const n = Math.floor(Number(saved[c.key]));
        if (Number.isFinite(n) && n > 0) state[c.key] = n;
      });
      const pct = Number(saved.percent);
      if (Number.isFinite(pct)) state.percent = Math.min(100, Math.max(0, pct));
    } catch (e) { /* storage unavailable or corrupt: start at zero */ }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }

  /* ---------- Build cards ---------- */
  grid.innerHTML = CURRENCIES.map(c => `
    <article class="glass card" data-card="${c.key}">
      <div class="card-top">
        <div class="coin3d ${c.icon}"><div class="face">$</div></div>
        <div>
          <div class="name">${c.name}</div>
          <div class="unit">Unit value: ${usd.format(c.value)}</div>
        </div>
      </div>
      <div class="qty-row">
        <button class="step" type="button" data-action="dec" data-key="${c.key}" aria-label="Decrease ${c.name}">-</button>
        <input class="qty" type="number" min="0" step="1" inputmode="numeric" data-key="${c.key}" aria-label="${c.name} quantity" value="0">
        <button class="step" type="button" data-action="inc" data-key="${c.key}" aria-label="Increase ${c.name}">+</button>
      </div>
      <div>
        <div class="amount-label">Amount</div>
        <div class="amount" id="amt-${c.key}">$0</div>
      </div>
    </article>`).join('');

  /* ---------- Animated number tween ---------- */
  const tweens = new Map();
  function tween(id, to, format) {
    const el = document.getElementById(id);
    if (!el) return;
    const st = tweens.get(id) || { val: 0, raf: 0 };
    tweens.set(id, st);
    cancelAnimationFrame(st.raf);
    const from = st.val;
    if (from === to) { el.textContent = format(to); return; }
    const t0 = performance.now();
    const duration = 700;
    const step = now => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = p < 1 ? from + (to - from) * eased : to;
      st.val = v;
      el.textContent = format(v);
      if (p < 1) st.raf = requestAnimationFrame(step);
    };
    st.raf = requestAnimationFrame(step);
  }

  const fmtMoney = v => usd.format(v);
  const fmtUnits = v => num.format(Math.round(v));
  const fmtPct = v => `${Number(v.toFixed(2))}%`;

  /* ---------- Rendering ---------- */
  function bumpCard(key) {
    const card = grid.querySelector(`[data-card="${key}"]`);
    if (!card) return;
    card.classList.remove('bump');
    void card.offsetWidth;
    card.classList.add('bump');
  }

  function refresh(changedKey) {
    let grand = 0;
    let units = 0;
    CURRENCIES.forEach(c => {
      const qty = state[c.key];
      const amount = qty * c.value;
      const input = grid.querySelector(`input[data-key="${c.key}"]`);
      if (input && document.activeElement !== input && input.value !== String(qty)) {
        input.value = qty;
      }
      tween('amt-' + c.key, amount, fmtMoney);
      tween('sum-' + c.key, amount, fmtMoney);
      grand += amount;
      units += qty;
      if (changedKey === c.key) bumpCard(c.key);
    });
    tween('grandTotal', grand, fmtMoney);
    tween('sumGrand', grand, fmtMoney);
    tween('heroUnits', units, fmtUnits);
    tween('sumUnits', units, fmtUnits);

    const pct = state.percent;
    const commission = grand * pct / 100;
    const remaining = grand - commission;
    tween('dashTotal', grand, fmtMoney);
    tween('dashCommission', commission, fmtMoney);
    tween('dashRemaining', remaining, fmtMoney);
    document.getElementById('dashPct').textContent = fmtPct(pct);
    const pctInput = document.getElementById('pctInput');
    if (document.activeElement !== pctInput) pctInput.value = pct;
    document.getElementById('pctSlider').value = pct;
    saveState();
  }

  function setQty(key, value) {
    state[key] = Math.max(0, Math.floor(Number(value) || 0));
    refresh(key);
  }

  /* ---------- Interactions ---------- */
  grid.addEventListener('click', e => {
    const btn = e.target.closest('button.step');
    if (!btn) return;
    const key = btn.dataset.key;
    const delta = btn.dataset.action === 'inc' ? 1 : -1;
    setQty(key, state[key] + delta);
  });

  grid.addEventListener('input', e => {
    const input = e.target;
    if (!input.matches('input.qty')) return;
    const key = input.dataset.key;
    if (input.value === '') { state[key] = 0; refresh(); return; }
    let v = Math.floor(Number(input.value));
    if (!Number.isFinite(v) || v < 0) { v = 0; input.value = 0; }
    state[key] = v;
    refresh();
  });

  grid.addEventListener('change', e => {
    const input = e.target;
    if (!input.matches('input.qty')) return;
    setQty(input.dataset.key, input.value);
    input.value = state[input.dataset.key];
  });

  grid.addEventListener('keydown', e => {
    if (!e.target.matches('input.qty')) return;
    if (['-', '+', 'e', 'E', '.'].includes(e.key)) e.preventDefault();
  });

  const pctInput = document.getElementById('pctInput');
  const pctSlider = document.getElementById('pctSlider');

  function setPercent(raw) {
    let n = Number(raw);
    if (!Number.isFinite(n)) n = 0;
    state.percent = Math.min(100, Math.max(0, n));
    refresh();
  }

  pctInput.addEventListener('input', () => {
    if (pctInput.value === '') { setPercent(0); return; }
    const n = Number(pctInput.value);
    if (n < 0 || n > 100) pctInput.value = Math.min(100, Math.max(0, n));
    setPercent(pctInput.value);
  });
  pctInput.addEventListener('change', () => {
    setPercent(pctInput.value);
    pctInput.value = state.percent;
  });
  pctInput.addEventListener('keydown', e => {
    if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
  });
  pctSlider.addEventListener('input', () => setPercent(pctSlider.value));

  function openModal() {
    modal.classList.add('open');
    confirmBtn.focus();
  }
  function closeModal() {
    modal.classList.remove('open');
    resetBtn.focus();
  }

  resetBtn.addEventListener('click', openModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  confirmBtn.addEventListener('click', () => {
    CURRENCIES.forEach(c => { state[c.key] = 0; });
    state.percent = 0;
    refresh();
    closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  /* ---------- Background particles ---------- */
  const canvas = document.getElementById('particles');
  const ctx = canvas.getContext('2d');
  let particles = [];
  let sparks = [];

  function makeSpark(fromBottom) {
    return {
      x: Math.random() * canvas.width,
      y: fromBottom ? canvas.height * (0.6 + Math.random() * 0.4) : Math.random() * canvas.height,
      r: Math.random() * 1.4 + 0.6,
      vy: -(Math.random() * 0.9 + 0.4),
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: Math.random() * 0.03 + 0.01,
      life: 0,
      maxLife: Math.random() * 300 + 200
    };
  }

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    sparks = Array.from({ length: 22 }, () => makeSpark(false));
    const count = Math.min(70, Math.floor((canvas.width * canvas.height) / 18000));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.8 + 0.4,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(Math.random() * 0.35 + 0.05),
      a: Math.random() * 0.6 + 0.2
    }));
  }

  function drawParticles() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -5) { p.y = canvas.height + 5; p.x = Math.random() * canvas.width; }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,30,60,${p.a})`;
      ctx.fill();
    });
    sparks.forEach((s, i) => {
      s.life++;
      s.y += s.vy;
      s.wobble += s.wobbleSpeed;
      const x = s.x + Math.sin(s.wobble) * 14;
      const fade = Math.sin(Math.min(1, s.life / s.maxLife) * Math.PI);
      ctx.beginPath();
      ctx.arc(x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,120,110,${fade})`;
      ctx.shadowColor = 'rgba(255,30,60,1)';
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
      if (s.life >= s.maxLife || s.y < -10) sparks[i] = makeSpark(true);
    });
    requestAnimationFrame(drawParticles);
  }

  window.addEventListener('resize', resizeCanvas);

  /* ---------- Init ---------- */
  loadState();
  resizeCanvas();
  drawParticles();
  refresh();
  setTimeout(() => loader.classList.add('hide'), 1000);
})();
