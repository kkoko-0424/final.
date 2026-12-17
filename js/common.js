/* 全站共用：頂部導覽列、選單、搜尋、購物車、頁尾 */
const NAV = [
  ['index.html', '首頁'], ['products.html', '商品列表'], ['new.html', '新品上市'],
  ['news.html', '最新消息'], ['login.html', '會員中心'], ['about.html', '關於我們']
];
const ICON = {
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>',
  cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 4h3l2.2 11h10.5l2-8H7"/><circle cx="9.5" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/></svg>',
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg>'
};
const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }, del(k) { try { localStorage.removeItem(k); } catch (e) { } } };
const money = n => 'NT$ ' + n.toLocaleString('zh-TW');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---- 扭蛋次數 ---- */
const Gacha = { get() { return +LS.get('gomenne-gacha') || 0; }, add(n) { LS.set('gomenne-gacha', Math.max(0, Gacha.get() + n)); } };

/* ---- 購物車（存在瀏覽器 localStorage） ---- */
const Cart = {
  get() { try { return JSON.parse(localStorage.getItem('gomenne-cart')) || []; } catch (e) { return []; } },
  save(c) { try { localStorage.setItem('gomenne-cart', JSON.stringify(c)); } catch (e) { } Cart.badge(); },
  add(id, qty = 1, variant = '') {
    const c = Cart.get(), it = c.find(x => x.id === id && x.variant === variant);
    if (it) it.qty += qty; else c.push({ id, qty, variant });
    Cart.save(c);
    const p = getProduct(id); toast(`已把 ${qty} 個「${p.name}${variant ? '（' + variant + '）' : ''}」放進購物車`, 'cart.html', '去結帳');
    const b = document.querySelector('.cart-btn'); if (b) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
  },
  addFree(id, mode) {
    const c = Cart.get(); c.push({ id, qty: 1, free: true, mode, variant: '' }); Cart.save(c);
    toast(`「${getProduct(id).name}」已免費放進購物車`, 'cart.html', '看購物車');
  },
  count() { return Cart.get().reduce((s, x) => s + x.qty, 0); },
  badge() { const n = Cart.count(); document.querySelectorAll('.badge').forEach(b => { b.textContent = n; b.hidden = !n; }); }
};

function toast(msg, href, label) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = esc(msg) + (href ? ` <a href="${href}">${label}</a>` : '');
  t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2800);
}

/* 數量 - 1 + 加入購物車 */
function buyBox(id, getVariant) {
  const box = document.createElement('div'); box.className = 'buy';
  box.innerHTML = `<div class="qty" role="group" aria-label="數量"><button type="button" aria-label="減少">−</button><output>1</output><button type="button" aria-label="增加">＋</button></div><button type="button" class="btn add">加入購物車</button>`;
  const out = box.querySelector('output'); let q = 1;
  const [minus, plus] = box.querySelectorAll('.qty button');
  minus.onclick = () => { q = Math.max(1, q - 1); out.textContent = q; };
  plus.onclick = () => { q = Math.min(99, q + 1); out.textContent = q; };
  box.querySelector('.add').onclick = () => { Cart.add(id, q, getVariant ? getVariant() : ''); q = 1; out.textContent = 1; };
  return box;
}

/* 會捏的商品圖：滑到畫面裡才建立，省效能 */
function squishFor(el, p, extra = {}) {
  return new Squishy(el, Object.assign({ src: p.img, mode: p.mode, soft: p.soft, bounce: p.bounce, shine: p.shine || 0, label: p.name + '，可以按壓的捏捏' }, p.look, extra));
}
const lazyIO = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting && !e.target._sq) { e.target._sq = squishFor(e.target, getProduct(e.target.dataset.id), JSON.parse(e.target.dataset.opt || '{}')); lazyIO.unobserve(e.target); }
}), { rootMargin: '200px' });
function lazySquish(el) { lazyIO.observe(el); }

/* 商品卡片（熱門商品、商品列表）：卡片上不能捏，點進商品頁才能試捏 */
function productCard(p) {
  const a = document.createElement('article'); a.className = 'pcard';
  a.innerHTML = `<a class="pcard-img" href="product.html#${p.id}" aria-label="${esc(p.name)}，點進去試捏">${p.tag?`<span class="sticker">${p.tag}</span>`:''}<img src="${p.img}" alt="" loading="lazy"><span class="go-try">點進去捏捏 →</span></a>
  <h3><a href="product.html#${p.id}">${esc(p.name)}</a></h3><p class="price">${money(p.price)}</p>`;
  a.appendChild(buyBox(p.id));
  return a;
}

/* 載入動畫：三顆星星各跳一下（約 1.1 秒）再淡出；第一次進網站不顯示 */
(function () {
  const L = document.querySelector('.loader'); if (!L) return;
  if (document.documentElement.classList.contains('noload')) { L.remove(); return; }
  const done = () => { const wait = Math.max(0, 1100 - performance.now()); setTimeout(() => { document.documentElement.classList.add('loaded'); setTimeout(() => L.remove(), 400); }, wait); };
  if (document.readyState === 'complete') done(); else addEventListener('load', done, { once: true });
  setTimeout(() => document.documentElement.classList.add('loaded'), 4000);
})();

/* ---- 頁首、選單、搜尋、頁尾 ---- */
function layout() {
  let here = location.pathname.split('/').pop() || 'index.html'; if (here === 'gift.html') here = 'login.html'; // 會員扭蛋屬於會員中心
  const head = document.createElement('header'); head.className = 'site-header';
  head.innerHTML = `<a class="brand" href="index.html" aria-label="勾麵捏ごめんね 首頁"><img src="img/logo.png" alt="勾麵捏ごめんね"></a>
  <nav class="tools" aria-label="工具列">
    <ul class="top-nav">${NAV.slice(1).map(([h, t]) => `<li><a href="${h}"${h === here ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul>
    <button type="button" class="icon-btn search-btn" aria-label="搜尋">${ICON.search}</button>
    <a class="icon-btn cart-btn" href="cart.html" aria-label="購物車">${ICON.cart}<span class="badge" hidden>0</span></a>
    <button type="button" class="icon-btn menu-btn" aria-label="選單" aria-expanded="false">${ICON.menu}</button>
  </nav>`;
  document.body.prepend(head);

  const drawer = document.createElement('div'); drawer.className = 'drawer'; drawer.hidden = true;
  drawer.innerHTML = `<div class="drawer-bg"></div><nav class="drawer-panel" aria-label="主選單">
    <button type="button" class="icon-btn close" aria-label="關閉選單">${ICON.close}</button>
    <img class="drawer-logo" src="img/logo.png" alt="">
    <ul>${NAV.map(([h, t]) => `<li><a href="${h}"${h === here ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul>
    <p class="muted small">已經被捏了 <b class="squish-total">0</b> 下</p></nav>`;
  document.body.appendChild(drawer);
  const menuBtn = head.querySelector('.menu-btn');
  const setMenu = on => {
    if (on) { drawer.hidden = false; requestAnimationFrame(() => drawer.classList.add('open')); drawer.querySelector('.close').focus(); drawer.querySelector('.squish-total').textContent = +LS.get('gomenne-squish') || 0; }
    else { drawer.classList.remove('open'); setTimeout(() => drawer.hidden = true, 250); }
    menuBtn.setAttribute('aria-expanded', on);
  };
  menuBtn.onclick = () => setMenu(true);
  drawer.querySelector('.close').onclick = drawer.querySelector('.drawer-bg').onclick = () => setMenu(false);

  const sr = document.createElement('div'); sr.className = 'search'; sr.hidden = true;
  sr.innerHTML = `<div class="search-box" role="dialog" aria-label="搜尋商品"><div class="search-row">${ICON.search}<input type="search" placeholder="找捏捏：果凍、吐司、馬卡龍…" aria-label="搜尋商品"><button type="button" class="icon-btn" aria-label="關閉搜尋">${ICON.close}</button></div><ul class="results"></ul></div>`;
  document.body.appendChild(sr);
  const inp = sr.querySelector('input'), res = sr.querySelector('.results');
  const render = () => {
    const q = inp.value.trim().toLowerCase();
    const list = PRODUCTS.filter(p => !q || (p.name + p.short + p.desc + (p.tag || '')).toLowerCase().includes(q));
    res.innerHTML = list.length ? list.map(p => `<li><a href="product.html#${p.id}"><img src="${p.img}" alt=""><span>${esc(p.name)}<small>${money(p.price)}</small></span></a></li>`).join('') : '<li class="muted">找不到，換個關鍵字試試？</li>';
  };
  const setSearch = on => { sr.hidden = !on; if (on) { render(); inp.focus(); } };
  head.querySelector('.search-btn').onclick = () => setSearch(true);
  sr.querySelector('.search-row button').onclick = () => setSearch(false);
  sr.addEventListener('click', e => { if (e.target === sr) setSearch(false); });
  inp.oninput = render;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { setSearch(false); if (!drawer.hidden) setMenu(false); } });

  const foot = document.createElement('footer'); foot.className = 'site-footer';
  foot.innerHTML = `<div class="foot-icons"><a href="about.html#contact" aria-label="寫信給我們"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="1.5"/><path d="M3 6l9 7 9-7"/></svg></a><a href="#" aria-label="勾麵捏 Instagram（示意）" onclick="return false"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r=".6" fill="currentColor"/></svg></a></div><p class="foot-name">勾麵捏企業股份有限公司</p><span class="foot-pad" aria-hidden="true"></span>`;
  document.body.appendChild(foot);
  Cart.badge();
}
layout();
/* 累積消費送扭蛋：每累積滿 GACHA_MIN 送一抽，零頭留到下次 */
Gacha.spent = () => +LS.get('gomenne-spent') || 0;
Gacha.addSpent = amt => { const t = Gacha.spent() + amt, n = Math.floor(t / GACHA_MIN); LS.set('gomenne-spent', t % GACHA_MIN); if (n) Gacha.add(n); return n; };
