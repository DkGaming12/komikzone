/* =====================================================
   KomikZone – app.js
   Data source: Shinigami (api.shngm.io) via proxy
   ===================================================== */

const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
const PROXY = isLocal ? 'http://localhost:3001' : '';

/* ── fetch with cache, timeout & clear errors ── */
const _apiCache = new Map();
const _inflight = new Map();

async function api(url, timeoutMs = 25000) {
  if (_apiCache.has(url)) return _apiCache.get(url);
  if (_inflight.has(url)) return _inflight.get(url);

  const p = (async () => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = await r.json();
      _apiCache.set(url, d);
      return d;
    } catch (e) {
      console.warn('API err:', url, e.message);
      return null;
    } finally {
      _inflight.delete(url);
    }
  })();

  _inflight.set(url, p);
  return p;
}

/* ── DOM helpers ── */
const $ = id => document.getElementById(id);
const $$ = s => [...document.querySelectorAll(s)];

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

let _toastTimer = null;

function showToast(msg, dur = 2800) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(hideToast, dur);
}

function hideToast() {
  clearTimeout(_toastTimer);
  $('toast')?.classList.remove('on');
}

/** Retry button box for failed loads — fn must be callable from onclick string */
function retryBox(msg = 'Gagal memuat data.') {
  return `<div class="empty-box" style="padding:3rem">
    <div class="ei">${ic('wifioff')}</div>
    <div class="et">${esc(msg)}</div>
    <div class="es">Periksa koneksi internet lalu coba lagi</div>
    <button class="btn-primary" style="margin-top:1rem" onclick="location.reload()">${ic('refresh')} Muat Ulang</button>
  </div>`;
}

/* ── State ── */
let curPg = 'home';
let prevPg = 'home';

let expSort = 'update', expType = '', expStatus = '';
let topType = '';
let allType = '';

let slideIdx = 0, slideN = 0, slideTimer = null;
let slidePos = 0;

/* ── URL routing (SEO: tiap halaman punya URL sendiri) ── */
const PAGE_PATHS = {
  home: { path: '/', title: '' },
  explore: { path: '/explore', title: 'Explore Komik' },
  top: { path: '/top', title: 'Top Komik' },
  allseries: { path: '/all-series', title: 'All Series' },
  genre: { path: '/genre', title: 'Genre Komik' },
  library: { path: '/bookmark', title: 'Library Favorit' },
  schedule: { path: '/jadwal', title: 'Jadwal Update Komik' },
  profile: { path: '/profil', title: 'Profil' },
  settings: { path: '/pengaturan', title: 'Pengaturan' },
  aura: { path: '/aura', title: 'Aura & Lencana' }
};
const DEFAULT_TITLE = document.title;
let _navPushed = false;

/** Update address bar + document.title + meta tags (SEO).
 *  Pindah "grup" halaman (mis. /manga → /chapter) = pushState;
 *  pindah item dalam grup yang sama (chapter 1 → chapter 2) = replaceState
 *  supaya history tidak penuh entri chapter. */
function setUrl(path, title, description, image) {
  try {
    const base = p => p.replace(/\/[^/]*$/, '');
    if (location.pathname !== path) {
      if (base(location.pathname) === base(path)) history.replaceState({}, '', path);
      else { history.pushState({}, '', path); _navPushed = true; }
    }
  } catch { }
  
  const fullTitle = title ? `${title} – KomikZone` : DEFAULT_TITLE;
  document.title = fullTitle;
  
  // Update Meta Tags untuk SEO dan Open Graph
  const setMeta = (name, content) => {
    if (!content) return;
    let el = document.querySelector(`meta[name="${name}"]`) || document.querySelector(`meta[property="${name}"]`);
    if (el) el.setAttribute('content', content);
  };
  
  const defaultDesc = "Baca manga, manhwa, manhua terlengkap. Update chapter terbaru setiap hari gratis!";
  const defaultImg = "https://www.komikzone.web.id/og-image.png";
  
  setMeta('description', description || defaultDesc);
  setMeta('og:title', fullTitle);
  setMeta('og:description', description || defaultDesc);
  setMeta('og:url', window.location.href);
  setMeta('og:image', image || defaultImg);
  setMeta('twitter:title', fullTitle);
  setMeta('twitter:description', description || defaultDesc);
  setMeta('twitter:image', image || defaultImg);
}

/** Tombol "← Kembali": pakai history bila kita yang push, agar URL ikut mundur */
function goBack() {
  if (_navPushed) history.back();
  else navigate(prevPg || 'home');
}

/** Restore halaman dari URL (popstate / direct load / back dari Google) */
function routeFromPath() {
  const p = decodeURIComponent(location.pathname).replace(/\/+$/, '') || '/';
  const q = new URLSearchParams(location.search).get('q');
  if (q) {
    const inp = $('q');
    if (inp) { inp.value = q; inp.dispatchEvent(new Event('input')); }
    return;
  }
  if (p === '/' || p === '/index.html') { navigate('home'); return; }
  if (p === '/explore') return navigate('explore');
  if (p === '/top') return navigate('top');
  if (p === '/all-series') return navigate('allseries');
  if (p === '/genre') return navigate('genre');
  if (p === '/bookmark') return navigate('library');
  if (p === '/jadwal') return navigate('schedule');
  if (p === '/profil') return navigate('profile');
  if (p === '/pengaturan') return navigate('settings');
  if (p === '/aura') return navigate('aura');
  let m;
  if ((m = p.match(/^\/genre\/([^/]+)$/))) return loadGenre(m[1], m[1].replace(/-/g, ' '), 1);
  if ((m = p.match(/^\/manga\/([^/]+)$/))) return openDetail(m[1]);
  if ((m = p.match(/^\/chapter\/([^/]+)$/))) return openReader(m[1]);
  if ((m = p.match(/^\/p\/([a-z]+)$/))) return showPage(m[1]);
  navigate('home');
}
window.addEventListener('popstate', routeFromPath);

/* ── Vector icons (Lucide-style, stroke=currentColor) ── */
const ICONS = {
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  hash: '<path d="M4 9h16"/><path d="M4 15h16"/><path d="M10 3 8 21"/><path d="M16 3l-2 18"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  library: '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>',
  bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M12 18h.01"/>',
  scroll: '<path d="M19 17V5a2 2 0 0 0-2-2H4"/><path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"/>',
  sparkles: '<path d="M9.94 15.5a2 2 0 0 0-1.44-1.44L2.37 12.5a.5.5 0 0 1 0-.98l6.13-1.56A2 2 0 0 0 9.94 8.5l1.56-6.13a.5.5 0 0 1 .98 0l1.56 6.13a2 2 0 0 0 1.44 1.44l6.13 1.56a.5.5 0 0 1 0 .98l-6.13 1.56a2 2 0 0 0-1.44 1.44l-1.56 6.13a.5.5 0 0 1-.98 0z"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  xsm: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  list: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  wifi: '<path d="M5 13a10 10 0 0 1 14 0"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M12 20h.01"/>',
  wifioff: '<path d="m2 2 20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M5 13a10 10 0 0 1 5.24-2.76"/><path d="M12 20h.01"/>',
  skip: '<path d="m6 4 14 8-14 8z" fill="currentColor" stroke="none"/><path d="M20 5v14"/>',
  play: '<path d="m6 4 14 8-14 8z" fill="currentColor" stroke="none"/>',
  coffee: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  frown: '<circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2"/><path d="M9 9h.01M15 9h.01"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><path d="M9 9h.01M15 9h.01"/>',
  package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 8.7 5 8.7-5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  loader: '<path d="M21 12a9 9 0 1 1-6.22-8.56"/>',
  star: '<path d="M12 2.6l2.9 5.87 6.48.94-4.69 4.57 1.11 6.45L12 17.37l-5.8 3.05 1.11-6.45L2.62 9.4l6.48-.94z" fill="currentColor" stroke="none"/>',
  swords: '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="9.5 17.5 21 6 21 3 18 3 6.5 14.5"/><line x1="11" x2="5" y1="19" y2="13"/><line x1="8" x2="4" y1="16" y2="20"/><line x1="5" x2="3" y1="21" y2="19"/>',
  map: '<path d="M9 3 3 5v16l6-2 6 2 6-2V3l-6 2-6-2z"/><path d="M9 3v16M15 5v16"/>',
  clapper: '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  wand: '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72Z"/><path d="m14 7 3 3"/><path d="M5 6v4M19 14v4M10 2v2M7 8H3M21 16h-4M11 3H9"/>',
  ghost: '<path d="M9 10h.01M15 10h.01"/><path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z"/>',
  rocket: '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  sprout: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  arrowleft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
};
function ic(name, cls) {
  if (name && name.startsWith('flag:')) return '<span class="flag-txt ' + (cls || '') + '">' + name.slice(5) + '</span>';
  return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}

/* ── Genre list (fallback if API empty) ── */
const GENRES_DEFAULT = [
  { name: 'Action', slug: 'action', icon: 'swords' },
  { name: 'Adventure', slug: 'adventure', icon: 'map' },
  { name: 'Comedy', slug: 'comedy', icon: 'smile' },
  { name: 'Drama', slug: 'drama', icon: 'clapper' },
  { name: 'Fantasy', slug: 'fantasy', icon: 'wand' },
  { name: 'Horror', slug: 'horror', icon: 'ghost' },
  { name: 'Mystery', slug: 'mystery', icon: 'search' },
  { name: 'Romance', slug: 'romance', icon: 'heart' },
  { name: 'Sci-Fi', slug: 'sci-fi', icon: 'rocket' },
  { name: 'Slice of Life', slug: 'slice-of-life', icon: 'leaf' },
  { name: 'Shounen', slug: 'shounen', icon: 'flame' },
  { name: 'Seinen', slug: 'seinen', icon: 'swords' },
  { name: 'Josei', slug: 'josei', icon: 'sprout' },
  { name: 'Shoujo', slug: 'shoujo', icon: 'sprout' },
  { name: 'Manhwa', slug: 'manhwa', icon: 'flag:KR' },
  { name: 'Manhua', slug: 'manhua', icon: 'flag:CN' },
  { name: 'Isekai', slug: 'isekai', icon: 'loader' },
  { name: 'Martial Arts', slug: 'martial-arts', icon: 'target' },
  { name: 'Supernatural', slug: 'supernatural', icon: 'eye' },
  { name: 'Psychological', slug: 'psychological', icon: 'zap' },
];

/* ─────────────────────────────────────────────────────
   CARD BUILDERS
───────────────────────────────────────────────────── */
function openReaderSafe(chSlug, title) {
  openReader(chSlug, title);
}

function buildCard(m, opts = {}) {
  const el = document.createElement('div');
  el.className = 'komik-card';
  el.onclick = () => openDetail(m.slug);

  const rank = opts.rank
    ? `<div class="kc-rank${opts.rank <= 3 ? ' top' : ''}">${opts.rank}</div>`
    : '';
  const typeLabel = m.type ? `<span class="kc-type tag t-${esc(m.type.toLowerCase())}">${esc(m.type)}</span>` : '';
  const score = m.score ? `<div class="kc-score">★ ${esc(m.score)}</div>` : '';
  const safeTitle = esc(m.title || '');

  // Build chapter badges (max 2) below title
  // "Chapter" dibungkus span agar bisa disingkat jadi "Ch." di layar kecil (CSS)
  const splitChTitle = t => {
    const s = String(t || '');
    return /^Chapter\s+/i.test(s)
      ? `<span class="kc-ch-word">Chapter</span> ${esc(s.replace(/^Chapter\s+/i, ''))}`
      : esc(s || 'Chapter');
  };
  let chaptersHtml = '';
  if (m.chapters && m.chapters.length > 0) {
    chaptersHtml = `<div class="kc-chapters">` + m.chapters.slice(0, 2).map(c => `
      <div class="kc-ch" data-ch="${esc(c.slug)}" data-title="${safeTitle}">
        <span class="kc-ch-num">${splitChTitle(c.title)}</span>
        <span class="kc-ch-time">${esc(c.date || '')}</span>
      </div>`).join('') + `</div>`;
  } else if (m.latestChapter) {
    chaptersHtml = `<div class="kc-chapters">
      <div class="kc-ch"><span class="kc-ch-num">${esc(m.latestChapter)}</span></div>
    </div>`;
  }

  el.innerHTML = `
    <div class="kc-thumb">
      <img class="kc-img" src="${esc(m.img || '')}" alt="${safeTitle}" loading="lazy"
        onload="this.parentElement.classList.add('loaded')"
        onerror="this.onerror=null;this.parentElement.classList.add('noimg','loaded');this.remove()">
      ${rank}${typeLabel}${score}
      <div class="kc-ov"><div class="kc-play">${ic('play')}</div></div>
    </div>
    <div class="kc-body">
      <div class="kc-title">${safeTitle || 'Tanpa Judul'}</div>
      ${chaptersHtml}
    </div>`;
  return el;
}

function buildUpdateRow(m, i) {
  const el = document.createElement('div');
  el.className = 'update-row';

  const typeLabel = m.type ? `<span class="up-type-badge t-${esc(m.type.toLowerCase())}">${esc(m.type)}</span>` : '';
  const safeTitle = esc(m.title || '');
  const chapters = (m.chapters || []).slice(0, 3).map(c => `
    <div class="up-ch" data-ch="${esc(c.slug)}" data-title="${safeTitle}">
      <span class="up-ch-num">${esc(c.title)}</span>
      <span class="up-ch-time">${esc(c.date || '')}</span>
    </div>`).join('');

  el.innerHTML = `
    <img class="up-thumb" src="${esc(m.img || '')}" alt="${safeTitle}" loading="lazy"
      onerror="this.onerror=null;this.style.display='none'">
    <div class="up-info">
      ${typeLabel}
      <div class="up-title">${safeTitle}</div>
      <div class="up-chapters">${chapters}</div>
    </div>`;
  el.onclick = () => openDetail(m.slug);
  return el;
}

/** Delegated click handler for chapter shortcuts inside cards */
document.addEventListener('click', e => {
  const ch = e.target.closest('.kc-ch, .up-ch');
  if (!ch) return;
  e.stopPropagation();
  if (ch.dataset.ch) openReader(ch.dataset.ch, ch.dataset.title || '');
});

function renderCards(gridId, items, { emptyMsg = 'Tidak ada komik' } = {}) {
  const g = $(gridId);
  if (!g) return;
  g.innerHTML = '';
  if (!items || !items.length) {
    g.innerHTML = `<div class="empty-box" style="padding:3rem;grid-column:1/-1">
      <div class="ei">${ic('frown')}</div><div class="et">${esc(emptyMsg)}</div></div>`;
    return;
  }
  items.forEach(m => g.appendChild(buildCard(m)));
}

const SKEL_CARD = `<div class="skel-card"><div class="skel-img"></div>
  <div class="kc-body"><div class="skel-line"></div><div class="skel-line s"></div></div></div>`;

const SKEL_DETAIL = `<div class="d-skel" style="animation: shimmer 1.6s ease infinite; padding-top: 1rem; max-width: 960px; margin: 0 auto;">
  <div style="display: flex; gap: 1.25rem; padding: 1.25rem;" class="d-skel-hero">
    <div style="width: 150px; height: 215px; border-radius: var(--r); background: var(--bg3); flex-shrink: 0;" class="d-skel-cover"></div>
    <div style="flex: 1; display: flex; flex-direction: column; justify-content: center;" class="d-skel-text">
      <div class="skel-line" style="height:28px; width:80%; margin-bottom:16px"></div>
      <div class="skel-line" style="width:40%; margin-bottom:10px"></div>
      <div class="skel-line" style="width:60%"></div>
      <div style="display: flex; gap: 10px; margin-top: 2rem;" class="d-skel-btns">
        <div class="skel-line" style="height:42px; width:130px; border-radius:21px"></div>
        <div class="skel-line" style="height:42px; width:150px; border-radius:21px"></div>
      </div>
    </div>
  </div>
  <div style="padding: 1.25rem;">
    <div class="skel-line"></div>
    <div class="skel-line"></div>
    <div class="skel-line s"></div>
    <div class="skel-line" style="margin-top:2rem; width:100%; height:200px; border-radius:var(--r)"></div>
  </div>
</div>`;

const SKEL_READER = `<div style="padding:2rem 1rem; width:100%; max-width:750px; margin:0 auto; animation: shimmer 1.6s ease infinite;">
  <div class="skel-line" style="height: 60vh; width: 100%; border-radius: var(--r2); margin-bottom:1rem;"></div>
  <div class="skel-line" style="height: 60vh; width: 100%; border-radius: var(--r2);"></div>
</div>`;

function gridLoading(gridId, n = 8) {
  const g = $(gridId);
  if (g) g.innerHTML = SKEL_CARD.repeat(n);
}

/* Smart pagination: 1 … 4 5 [6] 7 8 … 20 */
function paginate(pagerId, curPage, total, fnName) {
  const p = $(pagerId);
  if (!p) return;
  if (total <= 1) { p.innerHTML = ''; return; }

  const parts = [];
  const push = (label, page, opts = {}) => parts.push(
    `<button class="pg-btn${opts.cls ? ' ' + opts.cls : ''}" ${opts.dis ? 'disabled' : ''}
      ${page ? `data-pg="${page}" data-fn="${fnName}"` : ''}>${label}</button>`);

  push('‹', curPage - 1, { dis: curPage <= 1, cls: 'pg-arr' });

  const win = 2;
  let last = 0;
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || Math.abs(i - curPage) <= win) {
      if (last && i - last > 1) parts.push('<span class="pg-dots">…</span>');
      push(i, i, { cls: i === curPage ? 'on' : '' });
      last = i;
    }
  }

  push('›', curPage + 1, { dis: curPage >= total, cls: 'pg-arr' });

  p.innerHTML = parts.join('');
  p.classList.add('ready');

  // Geser grid dari arah pindah halaman (diatur handler klik pagination)
  if (window._pgDir) {
    const grid = document.getElementById(pagerId.replace('-pager', '-grid'));
    if (grid) {
      grid.classList.remove('pg-slide-r', 'pg-slide-l');
      void grid.offsetWidth; // restart animasi
      grid.classList.add(window._pgDir === 'r' ? 'pg-slide-r' : 'pg-slide-l');
    }
    window._pgDir = null;
  }
}

// Delegated pagination click
document.addEventListener('click', e => {
  const btn = e.target.closest('.pg-btn[data-pg]');
  if (!btn) return;
  const pg = parseInt(btn.dataset.pg);
  const fn = window[btn.dataset.fn];
  if (!(pg >= 1) || typeof fn !== 'function') return;
  // Arah pindah halaman harus jelas: halaman baru selalu dimulai dari atas
  // grid (sebelumnya viewport tetap di bawah, dekat pager, sehingga user
  // mendarat di posisi acak) + grid bergeser dari arah yang benar
  // (maju = dari kanan, mundur = dari kiri).
  const pager = btn.closest('.pager');
  const grid = pager && document.getElementById(pager.id.replace('-pager', '-grid'));
  const curBtn = pager?.querySelector('.pg-btn.on');
  const curPgNum = curBtn ? parseInt(curBtn.textContent) : NaN;
  // Arah dipakai paginate() untuk menganimasikan grid SETELAH konten baru
  // selesai dirender (kelas digeser di paginate, bukan di sini).
  window._pgDir = (!isNaN(curPgNum) && pg !== curPgNum) ? (pg > curPgNum ? 'r' : 'l') : null;
  fn(pg);
  if (grid) {
    const y = grid.getBoundingClientRect().top + window.scrollY - 76;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  }
});

/* ─────────────────────────────────────────────────────
   SLIDER
───────────────────────────────────────────────────── */
function initSlider(items) {
  const sl = $('feat-slides');
  const dot = $('feat-dots');
  if (!sl || !items.length) return;

  slideN = items.length;
  const mkSlide = (m, i, pos) => `
    <div class="feat-slide" data-i="${i}" data-pos="${pos}" data-slug="${esc(m.slug)}">
      ${m.img ? `<img class="feat-cover" src="${esc(m.img)}" alt="${esc(m.title || '')}" loading="lazy" onerror="this.style.opacity=0">` : ''}
      ${m.score ? `<span class="feat-rate">\u2605 ${esc(m.score)}</span>` : ''}
      <div class="feat-cap"><span class="feat-cap-title">${esc(m.title || '')}</span></div>
    </div>`;
  let slidesHtml = '';
  for (let repI = 0; repI < 3; repI++) items.forEach((m, i) => { slidesHtml += mkSlide(m, i, repI * slideN + i); });
  sl.innerHTML = slidesHtml;

  dot.innerHTML = items.map((_, i) =>
    `<button class="fdot${i === 0 ? ' on' : ''}" data-slide="${i}" aria-label="Slide ${i + 1}"></button>`).join('');

  clearInterval(slideTimer);
  slidePos = slideN;
  slideTimer = setInterval(() => goSlidePos(slidePos + 1), 5000);
  goSlidePos(slideN, false);
}

function goSlidePos(p, animate = true) {
  const sl = $('feat-slides');
  if (!sl || !sl.children.length || !slideN) return;
  slidePos = p;
  slideIdx = ((p % slideN) + slideN) % slideN;
  const card = sl.children[0];
  const w = card.offsetWidth;
  const gap = 18;
  const view = sl.parentElement.clientWidth;
  const x = view / 2 - (p * (w + gap) + w / 2);
  if (!animate) sl.style.transition = 'none';
  sl.style.transform = `translateX(${x}px)`;
  if (!animate) { void sl.offsetWidth; sl.style.transition = ''; }
  $$('.feat-slide').forEach(s2 => s2.classList.toggle('active', parseInt(s2.dataset.pos, 10) === p));
  $$('.fdot').forEach((d, j) => d.classList.toggle('on', j === slideIdx));
  if (p < slideN || p >= slideN * 2) {
    const np = p < slideN ? p + slideN : p - slideN;
    setTimeout(() => { if (slidePos === p) goSlidePos(np, false); }, animate ? 580 : 0);
  }
}

function goSlide(i) { goSlidePos(slideN + i); }

window.addEventListener('resize', () => { if (slideN) goSlidePos(slidePos, false); });

$('feat-prev').addEventListener('click', () => goSlidePos(slidePos - 1));
$('feat-next').addEventListener('click', () => goSlidePos(slidePos + 1));

// Slider click delegation (slide / dot / Baca button)
$('feat-slides').addEventListener('click', e => {
  const slide = e.target.closest('.feat-slide');
  if (!slide?.dataset.slug) return;
  const pos = parseInt(slide.dataset.pos || '0', 10);
  if (pos !== slidePos) { goSlidePos(pos); return; }
  openDetail(slide.dataset.slug);
});
$('feat-dots').addEventListener('click', e => {
  const d = e.target.closest('[data-slide]');
  if (d) goSlide(parseInt(d.dataset.slide));
});

/* ─────────────────────────────────────────────────────
   REKOMENDASI SLIDER — state
───────────────────────────────────────────────────── */
let _rekoAll = [];
let _rekoOffset = 0;
let _rekoPerPage = window.matchMedia('(max-width: 768px)').matches ? 2 : 4;

function renderRekoSlider() {
  const sl = $('reko-slider');
  if (!sl) return;
  const visible = _rekoAll.slice(_rekoOffset, _rekoOffset + _rekoPerPage);
  sl.innerHTML = '';
  if (!visible.length) {
    sl.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:2rem;color:var(--txt3);font-size:.85rem">Tidak ada data</div>`;
    return;
  }
  visible.forEach(m => sl.appendChild(buildCard(m)));
}

if ($('reko-prev')) $('reko-prev').addEventListener('click', () => {
  if (_rekoOffset <= 0) return;
  _rekoOffset = Math.max(0, _rekoOffset - _rekoPerPage);
  renderRekoSlider();
});

if ($('reko-next')) $('reko-next').addEventListener('click', () => {
  if (_rekoOffset + _rekoPerPage >= _rekoAll.length) return;
  _rekoOffset += _rekoPerPage;
  renderRekoSlider();
});

async function loadReko(type) {
  const sl = $('reko-slider');
  if (sl) sl.innerHTML = SKEL_CARD.repeat(4);
  _rekoOffset = 0;

  let d;
  if (type === 'all') {
    d = await api(`${PROXY}/api/home`);
    _rekoAll = [...(d?.featured || []), ...(d?.popular || [])];
  } else {
    d = await api(`${PROXY}/api/list?type=${encodeURIComponent(type)}&order=popular&page=1`);
    _rekoAll = d?.items || [];
  }
  const seen = new Set();
  _rekoAll = _rekoAll.filter(m => { if (seen.has(m.slug)) return false; seen.add(m.slug); return true; });

  if (!_rekoAll.length && sl) {
    sl.innerHTML = `<div style="grid-column:1/-1">${retryBox('Rekomendasi gagal dimuat.')}</div>`;
    return;
  }
  renderRekoSlider();
}

// Rekomendasi filter tabs
$$('#reko-blk .filt').forEach(btn => btn.addEventListener('click', () => {
  $$('#reko-blk .filt').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  loadReko(btn.dataset.reko);
}));

function updateRekoPerPage() {
  _rekoPerPage = window.matchMedia('(max-width: 768px)').matches ? 2 : 4;
}

let _resizeT;
window.addEventListener('resize', () => {
  clearTimeout(_resizeT);
  _resizeT = setTimeout(() => { updateRekoPerPage(); renderRekoSlider(); }, 150);
});

/* ─────────────────────────────────────────────────────
   UPDATE TERBARU — card grid + pagination
───────────────────────────────────────────────────── */
async function loadUpdateTerbaru(pg = 1) {
  gridLoading('update-grid');

  let d;
  if (pg === 1) {
    // Parallel: home updates (rich, with chapter badges) + page count
    const [homeData, listData] = await Promise.all([
      api(`${PROXY}/api/home`),
      api(`${PROXY}/api/list?page=1&order=update`)
    ]);
    d = homeData?.updates?.length ? homeData : listData;
    const totalPages = homeData?.updates?.length ? (listData?.totalPages || 1) : (listData?.totalPages || 1);
    renderCards('update-grid', d?.updates || d?.items);
    paginate('update-pager', 1, totalPages, 'loadUpdateTerbaru');
    return;
  }
  d = await api(`${PROXY}/api/list?page=${pg}&order=update`);
  if (!d?.items?.length) { renderCards('update-grid', null); }
  renderCards('update-grid', d?.items);
  paginate('update-pager', pg, d?.totalPages || 1, 'loadUpdateTerbaru');
}
window.loadUpdateTerbaru = loadUpdateTerbaru;

/* ─────────────────────────────────────────────────────
   HOME
───────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────
   RANK STRIP (ala Shinigami) — Rekomendasi / Harian /
   Mingguan / All Time, angka rank emas besar
───────────────────────────────────────────────────── */
async function loadRank(kind) {
  const row = $('rank-row');
  if (!row) return;
  row.innerHTML = '<div class="rank-loading">Memuat peringkat\u2026</div>';
  let items = [];
  try {
    if (kind === 'reko') {
      const d = await api(`${PROXY}/api/home`);
      const pop = d?.popular || [];
      const chMap = new Map(pop.map(m => [m.slug, m.latestChapter]));
      items = [...(d?.featured || []), ...pop].map(m =>
        m.latestChapter ? m : { ...m, latestChapter: chMap.get(m.slug) || '' });
    } else {
      const d = await api(`${PROXY}/api/top?range=${kind}`);
      items = d?.items || [];
    }
  } catch { items = []; }
  const seen = new Set();
  items = items.filter(m => { if (!m?.slug || seen.has(m.slug)) return false; seen.add(m.slug); return true; }).slice(0, 10);
  if (!items.length) {
    row.innerHTML = '<div class="rank-loading">Belum ada data peringkat.</div>';
    return;
  }
  row.innerHTML = items.map((m, i) => `
    <div class="rank-card" data-rslug="${esc(m.slug)}">
      <span class="rank-num">${i + 1}</span>
      ${m.img ? `<img src="${esc(m.img)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : ''}
      <div class="rank-info">
        <div class="rank-title">${esc(m.title || '')}</div>
        <div class="rank-sub">${esc(m.latestChapter || '')}${m.latestChapter && m.type ? ' \u00b7 ' : ''}${esc(m.type || '')}</div>
      </div>
    </div>`).join('');
}

$$('.rtab').forEach(b => b.addEventListener('click', () => {
  $$('.rtab').forEach(x => x.classList.toggle('active', x === b));
  loadRank(b.dataset.rank);
}));
$('rank-row')?.addEventListener('click', e => {
  const c = e.target.closest('[data-rslug]');
  if (c) openDetail(c.dataset.rslug);
});
$('rank-prev')?.addEventListener('click', () => { const r = $('rank-row'); if (r) r.scrollBy({ left: -460, behavior: 'smooth' }); });
$('rank-next')?.addEventListener('click', () => { const r = $('rank-row'); if (r) r.scrollBy({ left: 460, behavior: 'smooth' }); });

async function loadHome() {
  const d = await api(`${PROXY}/api/home`);
  if (!d) {
    const feat = $('featured');
    if (feat) feat.innerHTML = retryBox('Gagal memuat data utama.');
    showToast('Gagal memuat data. Coba refresh.');
    return;
  }

  // Featured slider + genre strip
  if (d.featured?.length) initSlider(d.featured);
  renderGenreStrip();

  // Strip peringkat (tab Rekomendasi di strip tetap ada)
  loadRank('reko');

  // Update Terbaru + Terakhir Dibaca (parallel)
  renderHistory();
  loadUpdateTerbaru(1);

  // Popular + Manhwa + Manhua (parallel, don't block each other)
  const pg = $('pop-grid');
  if (pg) {
    if (d.popular?.length) {
      pg.innerHTML = '';
      d.popular.forEach((m, i) => pg.appendChild(buildCard(m, { rank: i + 1 })));
    } else {
      pg.innerHTML = `<div style="grid-column:1/-1">${retryBox('Komik populer gagal dimuat.')}</div>`;
    }
  }

  const loadSection = async (gridId, type) => {
    const g = $(gridId);
    if (!g) return;
    const r = await api(`${PROXY}/api/list?type=${type}&order=popular&page=1`);
    if (r?.items?.length) {
      g.innerHTML = '';
      r.items.slice(0, 12).forEach(m => g.appendChild(buildCard(m)));
    } else {
      g.innerHTML = `<div style="grid-column:1/-1">${retryBox(`Komik ${type} gagal dimuat.`)}</div>`;
    }
  };
  loadSection('manhwa-grid', 'Manhwa');
  loadSection('manhua-grid', 'Manhua');

  renderSidebar(d);
}

/* ─────────────────────────────────────────────────────
   HOME SIDEBAR (Popular Series tabs + New Series + Genre)
───────────────────────────────────────────────────── */
let _wpopData = null;

function renderSidebar(d) {
  _wpopData = d?.popularRanked || {};
  renderWpop('weekly');

  const ns = $('ns-list');
  if (ns) {
    if (d?.newSeries?.length) {
      ns.innerHTML = d.newSeries.map(m => `
        <div class="ns-item" data-slug="${esc(m.slug)}">
          <div class="ns-thumb"><img src="${esc(m.img || '')}" alt="${esc(m.title)}" loading="lazy"
            onload="this.parentElement.classList.add('loaded')"
            onerror="this.onerror=null;this.parentElement.classList.add('noimg','loaded');this.remove()"></div>
          <div class="ns-info">
            <div class="ns-title">${esc(m.title)}</div>
            <div class="ns-meta">${(m.genres || []).map(esc).join(' · ')}${m.year ? ` · ${esc(m.year)}` : ''}</div>
          </div>
        </div>`).join('');
    } else {
      ns.innerHTML = `<div class="sw-empty">Series baru tidak tersedia.</div>`;
    }
  }
  adjustSideSticky();
}

function renderWpop(range) {
  const wrap = $('wpop-list');
  if (!wrap) return;
  const list = _wpopData?.[range] || [];
  wrap.innerHTML = list.length
    ? list.map(m => `
      <div class="wpop-item" data-slug="${esc(m.slug)}">
        <div class="wp-rank${m.rank <= 3 ? ' top' : ''}">${m.rank}</div>
        <div class="wp-thumb"><img src="${esc(m.img || '')}" alt="${esc(m.title)}" loading="lazy"
          onload="this.parentElement.classList.add('loaded')"
          onerror="this.onerror=null;this.parentElement.classList.add('noimg','loaded');this.remove()"></div>
        <div class="wp-info">
          <div class="wp-title">${esc(m.title)}</div>
          ${m.genres?.length ? `<div class="wp-genres">${m.genres.map(esc).join(' · ')}</div>` : ''}
          ${m.score ? `
          <div class="wp-rating">
            <div class="wp-bar"><i style="width:${esc(m.pct || Math.round(parseFloat(m.score) * 10))}%"></i></div>
            <span class="wp-score">★ ${esc(m.score)}</span>
          </div>` : ''}
        </div>
      </div>`).join('')
    : `<div class="sw-empty">Data tidak tersedia.</div>`;
}

$('wpop-tabs')?.addEventListener('click', e => {
  const t = e.target.closest('.wtab');
  if (!t) return;
  $$('#wpop-tabs .wtab').forEach(b => b.classList.remove('active'));
  t.classList.add('active');
  renderWpop(t.dataset.range);
});

// Sidebar item click → detail
$('wpop-list')?.addEventListener('click', e => {
  const it = e.target.closest('.wpop-item');
  if (it?.dataset.slug) openDetail(it.dataset.slug);
});
$('ns-list')?.addEventListener('click', e => {
  const it = e.target.closest('.ns-item');
  if (it?.dataset.slug) openDetail(it.dataset.slug);
});

/* Sticky sidebar: if taller than the viewport, anchor its bottom to the
   viewport bottom instead of its top — so the whole sidebar scrolls into
   view first, then sticks (like komikkita). */
function adjustSideSticky() {
  const side = document.querySelector('.home-side');
  if (!side) return;
  if (window.innerWidth <= 1024) { side.style.top = ''; return; }
  const navH = document.querySelector('#navbar')?.offsetHeight || 0;
  const h = side.offsetHeight;
  const gap = 12;
  const top = Math.min(navH + gap, window.innerHeight - h - gap);
  side.style.top = `${top}px`;
}
window.addEventListener('resize', adjustSideSticky);
window.addEventListener('load', adjustSideSticky);

/* ─────────────────────────────────────────────────────
   GENRE QUICK STRIP (below hero, like komikkita)
───────────────────────────────────────────────────── */
async function renderGenreStrip() {
  const wrap = $('genre-strip-inner');
  if (!wrap) return;

  let list = [];
  const d = await api(`${PROXY}/api/genres`);
  if (d?.genres?.length) list = d.genres;
  else list = GENRES_DEFAULT;

  // Compact: only show a curated shortlist to keep the strip tidy
  const HOT = ['action', 'adventure', 'comedy', 'drama', 'fantasy', 'horror', 'mystery',
    'romance', 'sci-fi', 'slice-of-life', 'supernatural', 'psychological', 'martial-arts', 'isekai'];
  const short = HOT.map(s => list.find(g => g.slug === s)).filter(Boolean);
  let tasteSlugs = [];
  try { tasteSlugs = (JSON.parse(localStorage.getItem('kz_taste') || '[]')).map(n => String(n).toLowerCase().replace(/\s+/g, '-')); } catch { }
  if (tasteSlugs.length) short.sort((a, b) => (tasteSlugs.includes(b.slug) ? 1 : 0) - (tasteSlugs.includes(a.slug) ? 1 : 0));
  const finalList = short.length >= 8 ? short : list.slice(0, 16);

  wrap.innerHTML = finalList.map(g =>
    `<button class="gs-chip" data-gslug="${esc(g.slug)}" data-gname="${esc(g.name)}">${esc(g.name)}</button>`
  ).join('');

  // Sidebar genre widget (full list, like komikkita)
  const side = $('side-genres');
  if (side) {
    side.innerHTML = list.map(g =>
      `<button class="sg-link" data-gslug="${esc(g.slug)}" data-gname="${esc(g.name)}">${esc(g.name)}</button>`
    ).join('');
  }
  adjustSideSticky();
}

$('genre-strip-inner')?.addEventListener('click', e => {
  const chip = e.target.closest('.gs-chip');
  if (chip) loadGenre(chip.dataset.gslug, chip.dataset.gname, 1);
});
$('side-genres')?.addEventListener('click', e => {
  const g = e.target.closest('.sg-link');
  if (g) loadGenre(g.dataset.gslug, g.dataset.gname, 1);
});

/* ─────────────────────────────────────────────────────
   HISTORY
───────────────────────────────────────────────────── */
function getHistory() {
  try { return JSON.parse(localStorage.getItem('kz_history')) || []; }
  catch { return []; }
}

function saveHistory(mangaSlug, title, img, chapterSlug, chapterTitle) {
  let h = getHistory();
  h = h.filter(x => x.mangaSlug !== mangaSlug);
  h.unshift({ mangaSlug, title, img, chapterSlug, chapterTitle, time: Date.now() });
  if (h.length > 15) h = h.slice(0, 15);
  try { localStorage.setItem('kz_history', JSON.stringify(h)); } catch { }
}

function clearHistory() {
  localStorage.removeItem('kz_history');
  renderHistory();
}

/* ─── Statistik baca harian + streak ─── */
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const getReadStats = () => { try { return JSON.parse(localStorage.getItem('kz_read_stats')) || {}; } catch { return {}; } };
function bumpReadStat() {
  try {
    const s = getReadStats();
    const k = dayKey();
    s[k] = (s[k] || 0) + 1;
    // prune > 120 hari
    const cutoff = dayKey(new Date(Date.now() - 120 * 864e5));
    for (const key of Object.keys(s)) if (key < cutoff) delete s[key];
    localStorage.setItem('kz_read_stats', JSON.stringify(s));
  } catch {}
}
function calcStreak(s) {
  let streak = 0;
  const d = new Date();
  if (!s[dayKey(d)]) d.setDate(d.getDate() - 1); // hari ini belum baca → mulai dari kemarin
  while (s[dayKey(d)] > 0) { streak++; d.setDate(d.getDate() - 1); }
  return streak;
}
function renderReadStats() {
  const s = getReadStats();
  const today = s[dayKey()] || 0;
  let week = 0;
  for (let i = 0; i < 7; i++) week += s[dayKey(new Date(Date.now() - i * 864e5))] || 0;
  const total = Object.values(s).reduce((a, b) => a + b, 0);
  const streak = calcStreak(s);
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set('st-today', today);
  set('st-week', week);
  set('st-total', total >= 1000 ? (total / 1000).toFixed(1) + 'k' : total);
  set('st-streak', streak);
}

function renderHistory() {
  const h = getHistory();
  const blk = $('history-blk');
  const row = $('history-row');
  if (!blk || !row) return;

  if (!h.length) { blk.style.display = 'none'; return; }
  blk.style.display = '';
  row.innerHTML = h.map(x => `
    <div class="hist-card" data-ch="${esc(x.chapterSlug)}">
      <img class="hist-img" src="${esc(x.img || '')}" loading="lazy" onerror="this.onerror=null;this.style.display='none'">
      <div class="hist-info">
        <div class="hist-title">${esc(x.title)}</div>
        <div class="hist-ch">${esc(x.chapterTitle)}</div>
        <div class="hist-time">Dibaca pada ${new Date(x.time).toLocaleDateString('id-ID')}</div>
      </div>
    </div>
  `).join('');
}

$('history-row')?.addEventListener('click', e => {
  const c = e.target.closest('.hist-card');
  if (c?.dataset.ch) openReader(c.dataset.ch, '');
});

let libFType = '';
let libFSort = 'read';
const LIB_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function libReadDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const diff = Date.now() - ts;
  const DAY = 864e5;
  if (diff < 3600e3) return 'Dibaca baru saja';
  if (diff < DAY) return `Dibaca ${Math.max(1, Math.floor(diff / 3600e3))} jam lalu`;
  if (diff < 2 * DAY) return 'Dibaca kemarin';
  if (diff < 30 * DAY) return `Dibaca ${Math.floor(diff / DAY)} hari lalu`;
  return `Dibaca ${d.getDate()} ${LIB_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
const BELL_ON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
const BELL_OFF = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.7 3A6 6 0 0 1 18 8c0 7 3 9 3 9h-3.6"/><path d="M6.3 6.3C6.1 6.8 6 7.4 6 8c0 7-3 9-3 9h14"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="m2 2 20 20"/></svg>';
const TRASH_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';

function renderLibHistory() {
  const box = $('history-list');
  if (!box) return;
  const h = getHistory();
  const cnt = $('lib-cnt-hist');
  if (cnt) cnt.textContent = h.length || '';
  if (!h.length) {
    box.innerHTML = `<div class="sr-empty">Belum ada riwayat baca.</div>`;
    return;
  }
  box.innerHTML = h.map(x => `
    <div class="lb-row" data-hslug="${esc(x.mangaSlug)}" data-hch="${esc(x.chapterSlug || '')}">
      <div class="lb-cover"><img src="${esc(x.img || '')}" loading="lazy" alt="" onerror="this.style.display='none'"></div>
      <div class="lb-main">
        <h3 class="lb-title">${esc(x.title || '')}</h3>
        <div class="lb-sub">${esc(x.chapterTitle || '')}</div>
        <div class="lb-date">${esc(libReadDate(x.time))}</div>
      </div>
    </div>`).join('');
}

function renderLibrary() {
  const grid = $('library-grid');
  if (!grid) return;
  updateOffCount();
  renderReadStats();
  renderLibHistory();
  const list = (function() { try { return JSON.parse(localStorage.getItem('kz_bookmarks')) || []; } catch { return []; } })();
  const cnt = $('lib-cnt-fav');
  if (cnt) cnt.textContent = list.length || '';
  if (!list.length) {
    grid.innerHTML = `<div class="empty-box" style="padding: 3rem 1rem;">
      <div class="ei">${ic('bookmark')}</div>
      <div class="et">Belum Ada Bookmark</div>
      <div class="es">Anda belum menyimpan komik apa pun. Klik "Simpan Favorit" pada komik untuk membacanya nanti.</div>
    </div>`;
    return;
  }
  const muted = getNotifMuted();
  let view = list.slice();
  if (libFType) view = view.filter(b => String(b.type || '').toLowerCase() === libFType.toLowerCase());
  const hTime = s => { const h = getHistory().find(x => x.mangaSlug === s); return h ? h.time || 0 : 0; };
  if (libFSort === 'az') view.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
  else if (libFSort === 'ch') view.sort((a, b) => (b.totalCh || 0) - (a.totalCh || 0));
  else view.sort((a, b) => hTime(b.slug) - hTime(a.slug));
  if (!view.length) {
    grid.innerHTML = `<div class="sr-empty">Tidak ada komik ${esc(libFType)} di Pustaka kamu.</div>`;
    return;
  }
  grid.innerHTML = view.map(m => {
    const hist = getHistory().find(x => x.mangaSlug === m.slug);
    const num = hist ? String(hist.chapterTitle || '').match(/[\d.]+/) : null;
    const cur = num ? parseFloat(num[0]) : 0;
    const pct = (hist && m.totalCh) ? Math.min(100, Math.round(cur / m.totalCh * 100)) : 0;
    const progTxt = m.totalCh ? (hist ? `Ch. ${cur || '?'} dari ${m.totalCh}` : `${m.totalCh} chapter • belum dibaca`) : (hist ? esc(hist.chapterTitle || '') : 'Belum dibaca');
    const isMuted = muted.includes(m.slug);
    return `
    <div class="lb-row" data-slug="${esc(m.slug)}">
      <div class="lb-cover" data-open="${esc(m.slug)}"><img src="${esc(m.img || '')}" loading="lazy" alt="" onerror="this.style.display='none'"></div>
      <div class="lb-main">
        <div class="lb-top">
          <h3 class="lb-title" data-open="${esc(m.slug)}">${esc(m.title)}</h3>
          <button class="lb-icon-btn" data-delbm="${esc(m.slug)}" title="Hapus dari Library" aria-label="Hapus">${TRASH_IC}</button>
        </div>
        <div class="lb-sub">${progTxt}</div>
        ${m.totalCh ? `<div class="kc-prog lb-prog"><div class="kc-prog-bar" style="width:${pct}%"></div></div>` : ''}
        ${hist ? `<div class="lb-date">${esc(libReadDate(hist.time))}</div>` : ''}
        <div class="lb-actions">
          ${hist && hist.chapterSlug ? `<button class="lb-continue" data-continue="${esc(hist.chapterSlug)}" data-ctitle="${esc(m.title)}">Lanjut baca</button>` : `<button class="lb-continue" data-open="${esc(m.slug)}">Mulai baca</button>`}
          <button class="lb-icon-btn big ${isMuted ? 'muted' : ''}" data-mute="${esc(m.slug)}" title="${isMuted ? 'Notifikasi dimatikan' : 'Notifikasi aktif'}" aria-label="Notifikasi">${isMuted ? BELL_OFF : BELL_ON}</button>
        </div>
      </div>
    </div>`;
  }).join('');
}

$('library-grid')?.addEventListener('click', e => {
  const del = e.target.closest('[data-delbm]');
  if (del) {
    const slug = del.dataset.delbm;
    const list = (function() { try { return JSON.parse(localStorage.getItem('kz_bookmarks')) || []; } catch { return []; } })();
    try { localStorage.setItem('kz_bookmarks', JSON.stringify(list.filter(b => b.slug !== slug))); } catch { }
    renderLibrary();
    showToast('Dihapus dari Library', 1800);
    return;
  }
  const mu = e.target.closest('[data-mute]');
  if (mu) {
    const slug = mu.dataset.mute;
    const cur = getNotifMuted();
    setNotifMuted(cur.includes(slug) ? cur.filter(x => x !== slug) : [...cur, slug]);
    renderLibrary();
    return;
  }
  const cont = e.target.closest('[data-continue]');
  if (cont) { openReader(cont.dataset.continue, cont.dataset.ctitle || ''); return; }
  const op = e.target.closest('[data-open]');
  if (op) openDetail(op.dataset.open);
});

$('history-list')?.addEventListener('click', e => {
  const row = e.target.closest('[data-hslug]');
  if (!row) return;
  if (row.dataset.hch) openReader(row.dataset.hch, '');
  else openDetail(row.dataset.hslug);
});

$('lib-clear-hist')?.addEventListener('click', () => {
  clearHistory();
  renderLibrary();
  showToast('Riwayat dihapus', 1800);
});
$('clear-history')?.addEventListener('click', clearHistory);

/* ─────────────────────────────────────────────────────
   EXPLORE
───────────────────────────────────────────────────── */
async function loadExplore(pg = 1) {
  gridLoading('exp-grid');
  let url = `${PROXY}/api/list?page=${pg}&order=${expSort}`;
  if (expType) url += `&type=${encodeURIComponent(expType)}`;
  if (expStatus) url += `&status=${encodeURIComponent(expStatus)}`;
  const d = await api(url);
  if (!d) {
    $('exp-grid').innerHTML = retryBox('Daftar komik gagal dimuat.');
    $('exp-pager').innerHTML = '';
    return;
  }
  renderCards('exp-grid', d.items, { emptyMsg: 'Tidak ada komik dengan filter ini' });
  paginate('exp-pager', pg, d.totalPages || 1, 'loadExplore');
}
window.loadExplore = loadExplore;

$$('#pg-explore .filt[data-t]').forEach(b => b.addEventListener('click', () => {
  $$('#pg-explore .filt[data-t]').forEach(x => x.classList.remove('active'));
  b.classList.add('active'); expType = b.dataset.t; loadExplore(1);
}));
$$('#pg-explore .sfilt').forEach(b => b.addEventListener('click', () => {
  $$('#pg-explore .sfilt').forEach(x => x.classList.remove('active'));
  b.classList.add('active'); expStatus = b.dataset.s; loadExplore(1);
}));
$('exp-sort').addEventListener('change', () => { expSort = $('exp-sort').value; loadExplore(1); });

/* ─────────────────────────────────────────────────────
   TOP
───────────────────────────────────────────────────── */
async function loadTop(pg = 1) {
  gridLoading('top-grid');
  let url = `${PROXY}/api/top?page=${pg}`;
  if (topType) url += `&type=${encodeURIComponent(topType)}`;
  const d = await api(url);
  if (!d) {
    $('top-grid').innerHTML = retryBox('Top komik gagal dimuat.');
    $('top-pager').innerHTML = '';
    return;
  }
  renderCards('top-grid', d.items);
  paginate('top-pager', pg, d.totalPages || 1, 'loadTop');
}
window.loadTop = loadTop;

$$('#pg-top .filt').forEach(b => b.addEventListener('click', () => {
  $$('#pg-top .filt').forEach(x => x.classList.remove('active'));
  b.classList.add('active'); topType = b.dataset.t === 'all' ? '' : b.dataset.t; loadTop(1);
}));

/* ─────────────────────────────────────────────────────
   JADWAL UPDATE (Senin–Minggu)
───────────────────────────────────────────────────── */
let schData = null;
let schDay = (() => { const d = new Date().getDay(); return d === 0 ? 7 : d; })(); // 1=Senin..7=Minggu

async function loadSchedule() {
  gridLoading('sch-grid');
  if (!schData) {
    const d = await api(`${PROXY}/api/schedule`);
    if (!d || !d.days) {
      $('sch-grid').innerHTML = retryBox('Jadwal gagal dimuat.');
      return;
    }
    schData = d.days;
  }
  $$('#sch-days .filt').forEach(b => b.classList.toggle('active', +b.dataset.d === schDay));
  renderCards('sch-grid', schData[schDay] || [], { emptyMsg: 'Belum ada komik yang update hari ini' });
}
window.loadSchedule = loadSchedule;

$$('#sch-days .filt').forEach(b => b.addEventListener('click', () => {
  $$('#sch-days .filt').forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  schDay = +b.dataset.d;
  renderCards('sch-grid', (schData && schData[schDay]) || [], { emptyMsg: 'Belum ada komik yang update hari ini' });
}));

/* ─────────────────────────────────────────────────────
   ALL SERIES
───────────────────────────────────────────────────── */
let allOrder = 'update';
let _allItems = [];
let _allPage = 1;

function buildSeriesRow(m, rank) {
  const el = document.createElement('article');
  el.className = 'sr-row';
  el.onclick = () => openDetail(m.slug);
  const meta1 = [m.type, m.status].filter(Boolean).map(esc).join(' · ');
  const chNum = String(m.latestChapter || '').replace(/^Ch\.\s*/i, '');
  el.innerHTML = `
    <div class="sr-cover"><img src="${esc(m.img || '')}" loading="lazy" alt="" onerror="this.style.display='none'"></div>
    <div class="sr-main">
      <h3 class="sr-title">${esc(m.title || '')}</h3>
      ${meta1 ? `<div class="sr-meta1">${meta1}</div>` : ''}
      <div class="sr-meta2"><span class="sr-rank">#${rank}</span>${m.bm ? `<span class="sr-sep">·</span><span class="sr-bm"><svg class="sr-bm-ic" viewBox="0 0 24 24" fill="#38bdf8" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>${Number(m.bm).toLocaleString('id-ID')}</span>` : ''}${m.score ? `<span class="sr-sep">·</span><span class="sr-score">★ ${esc(m.score)}</span>` : ''}</div>
      ${m.synopsis ? `<p class="sr-syn">${esc(m.synopsis)}</p>` : ''}
      ${chNum ? `<div class="sr-ch"><span class="sr-ch-n">Chapter ${esc(chNum)}</span>${m.latestDate ? `<span class="sr-sep">·</span><span class="sr-ch-t">${esc(m.latestDate)}</span>` : ''}</div>` : ''}
    </div>`;
  return el;
}

function renderSeriesRows(items) {
  const g = $('all-grid');
  if (!g) return;
  g.innerHTML = '';
  if (!items.length) {
    g.innerHTML = `<div class="sr-empty">Tidak ada komik yang cocok.</div>`;
    return;
  }
  items.forEach(m => g.appendChild(buildSeriesRow(m, m._rank || 0)));
}

async function loadAllSeries(pg = 1) {
  const g = $('all-grid');
  if (g) g.innerHTML = '<div class="sr-empty">Memuat daftar komik...</div>';
  let url = `${PROXY}/api/list?page=${pg}&order=${encodeURIComponent(allOrder)}`;
  if (allType) url += `&type=${encodeURIComponent(allType)}`;
  const d = await api(url);
  if (!d) {
    if (g) g.innerHTML = retryBox('Daftar seri gagal dimuat.');
    $('all-pager').innerHTML = '';
    return;
  }
  _allPage = pg;
  _allItems = (d.items || []).map((m, i) => ({ ...m, _rank: (pg - 1) * 24 + i + 1 }));
  const q = $('all-q');
  renderSeriesRows(q && q.value.trim() ? _allItems.filter(m => (m.title || '').toLowerCase().includes(q.value.trim().toLowerCase())) : _allItems);
  paginate('all-pager', pg, d.totalPages || 1, 'loadAllSeries');
}
window.loadAllSeries = loadAllSeries;

$('all-ftype')?.addEventListener('change', e => { allType = e.target.value; loadAllSeries(1); });

$('all-sort')?.addEventListener('change', e => { allOrder = e.target.value; loadAllSeries(1); });
$('all-q')?.addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  renderSeriesRows(q ? _allItems.filter(m => (m.title || '').toLowerCase().includes(q)) : _allItems);
});

/* ─────────────────────────────────────────────────────
   GENRE PAGE
───────────────────────────────────────────────────── */
async function buildGenreTiles() {
  const grid = $('genre-grid');
  if (!grid) return;

  let list = [];
  const d = await api(`${PROXY}/api/genres`);
  if (d?.genres?.length) list = d.genres;
  else list = GENRES_DEFAULT; // offline fallback

  const iconFor = name => ic((GENRES_DEFAULT.find(g => g.name.toLowerCase() === name.toLowerCase()) || {}).icon || 'library');

  grid.innerHTML = list.map(g => `
    <div class="genre-tile" title="${esc(g.name)}" data-gslug="${esc(g.slug)}" data-gname="${esc(g.name)}">
      <span class="genre-icon">${iconFor(g.name)}</span>
      <span class="genre-name">${esc(g.name)}</span>
    </div>`).join('');

  grid.onclick = e => {
    const t = e.target.closest('.genre-tile');
    if (t) loadGenre(t.dataset.gslug, t.dataset.gname, 1);
  };
}

async function loadGenre(slug, name, pg = 1) {
  gSlug = slug; gName = name;
  navigate('genreview');
  setUrl(`/genre/${slug}`, `Genre ${name}`);
  const ht = $('genre-view-title');
  if (ht) ht.textContent = name;
  gridLoading('genre-view-grid', 12);
  const d = await api(`${PROXY}/api/genre/${encodeURIComponent(slug)}?page=${pg}`);
  if (!d) {
    $('genre-view-grid').innerHTML = retryBox(`Komik genre "${name}" gagal dimuat.`);
    $('genre-view-pager').innerHTML = '';
    return;
  }
  renderCards('genre-view-grid', d.items);
  paginate('genre-view-pager', pg, d.totalPages || 1, 'loadGenreCb');
}
window.loadGenreCb = (pg) => loadGenre(gSlug, gName, pg);

let gSlug = '', gName = '';

/* ─────────────────────────────────────────────────────
   DETAIL PAGE
───────────────────────────────────────────────────── */
async function openDetail(slug) {
  if (!slug) return;
  prevPg = curPg;
  navigate('detail');
  setUrl(`/manga/${slug}`);
  const root = $('detail-root');
  root.innerHTML = SKEL_DETAIL;

  const d = await api(`${PROXY}/api/manga/${encodeURIComponent(slug)}`);
  if (!d || !d.title) {
    root.innerHTML = `<div class="empty-box" style="padding:5rem">
      <div class="ei">${ic('frown')}</div><div class="et">Gagal memuat komik</div>
      <div class="es">Sumber data mungkin sibuk. Silakan coba lagi.</div>
      <button class="btn-primary" style="margin-top:1rem" onclick="openDetail('${esc(slug)}')">${ic('refresh')} Coba Lagi</button>
      <button class="btn-primary" style="margin-top:1rem;background:transparent;color:inherit" onclick="goBack()">← Kembali</button>
    </div>`;
    return;
  }

  const scCol = '#d4af37';
  const syn = d.synopsis || 'Sinopsis tidak tersedia.';
  const shortDesc = syn.length > 150 ? syn.substring(0, 147) + '...' : syn;
  setUrl(`/manga/${slug}`, d.title, shortDesc, d.img);

  root.innerHTML = `
    <button class="detail-back" onclick="goBack()">← Kembali</button>

    <div class="d-hero">
      <div class="d-bg" style="background-image:url('${esc(d.img || '')}')"></div>
      <div class="d-fog"></div>
      <div class="d-wrap2">
        <img class="d-banner" src="${esc(d.banner || d.img || '')}" alt="${esc(d.title)}" loading="lazy"
          onerror="this.onerror=null;this.style.display='none'">
        <h1 class="d-title">${esc(d.title)}</h1>
        ${d.altTitle ? `<div class="d-alt">${esc(d.altTitle)}</div>` : ''}
        <div class="d-meta">${d.type ? `<span>${esc(d.type)}</span>` : ''}${d.type && d.status ? '<span class="d-meta-sep">/</span>' : ''}${d.status ? `<span>${esc(d.status)}</span>` : ''}</div>
        <div class="d-stats">
          ${d.score ? `<div class="d-stat"><div class="d-val sc" style="color:${scCol}">${esc(d.score)}</div><div class="d-lbl-s">Rating</div></div>` : ''}
          ${(d.chapters || []).length ? `<div class="d-stat"><div class="d-val">${d.chapters.length}</div><div class="d-lbl-s">Chapter</div></div>` : ''}
          ${d.views ? `<div class="d-stat"><div class="d-val">${esc(d.views)}</div><div class="d-lbl-s">Views</div></div>` : ''}
        </div>
        <div class="d-actions">
          <button class="btn-primary" id="d-read-btn"></button>
          <button class="btn-ghost" id="d-notif-btn"></button>
          <button class="btn-ghost" id="d-bm-btn" title="Simpan ke Library"></button>
          <button class="btn-ghost" id="d-share-btn" title="Bagikan komik ini">${ic('upload')} Bagikan</button>
        </div>
        <p class="d-syn">${esc(syn)}</p>
        <button class="d-detailbar" id="d-detail-toggle">${ic('hash')} Detail Komik</button>
        <div class="d-card d-detail hidden" id="d-detail-panel">
          ${dRow('Tipe', d.type)}
          ${dRow('Status', d.status)}
          ${dRow('Author', d.author)}
          ${dRow('Score', d.score)}
          ${(d.genres || []).length ? `<div class="d-genre-tags">${d.genres.map(g => `<span class="d-gtag" data-gslug="${esc(g.toLowerCase().replace(/\s+/g, '-'))}" data-gname="${esc(g)}">${esc(g)}</span>`).join('')}</div>` : ''}
        </div>
      </div>
    </div>

    ${adBlock(2)}

    <!-- Chapter list -->
    <div class="ch-section" id="ch-section">
      <h3><span>${ic('library')} Chapter <span class="ch-count">${(d.chapters || []).length}</span></span></h3>
      <div class="ch-tools">
        <div class="ch-search">${ic('search')}<input id="ch-q" type="text" placeholder="Cari chapter..." autocomplete="off"></div>
        <button class="ch-sort" id="ch-sort">${ic('refresh')} <span id="ch-sort-lbl">Terbaru</span></button>
      </div>
      <div class="ch-list" id="ch-list">
        ${buildChapterList(d.chapters || [], { slug, title: d.title, img: d.img })}
      </div>
    </div>

    <!-- Slot iklan -->
    ${adBlock(1)}

    <!-- Komik mirip -->
    <div class="ch-section" id="similar-section">
      <h3><span>${ic('library')} Komik Mirip</span></h3>
      <div class="card-grid" id="similar-grid"></div>
    </div>`;

  // Wire up interactions
  // Tombol utama: "Lanjut Baca" bila pengunjung punya riwayat, selain itu
  // "Baca Chapter Awal". Tombol kedua selalu "Baca Chapter Terbaru".
  const readBtn = $('d-read-btn');
  const notifBtn = $('d-notif-btn');
  const bmBtn = $('d-bm-btn');
  const shareBtn = $('d-share-btn');
  const detailToggle = $('d-detail-toggle');
  const detailPanel = $('d-detail-panel');
  if (detailToggle && detailPanel) detailToggle.onclick = () => detailPanel.classList.toggle('hidden');
  if (shareBtn) shareBtn.onclick = async () => {
    const shareData = {
      title: d.title,
      text: `Baca ${d.title} bahasa Indonesia gratis di KomikZone!`,
      url: location.href
    };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch {}
    } else {
      try {
        await navigator.clipboard.writeText(location.href);
        showToast('Link disalin! Bagikan ke temanmu', 2500);
      } catch { showToast('Gagal menyalin link', 2000); }
    }
  };

  // Logic for Bookmarks
  const getBms = () => { try { return JSON.parse(localStorage.getItem('kz_bookmarks')) || []; } catch { return []; } };
  const bms = getBms();
  let isBm = bms.some(b => b.slug === slug);
  bmBtn.innerHTML = isBm ? ic('check') + ' Tersimpan' : ic('bookmark') + ' Simpan Favorit';
  if (isBm) bmBtn.classList.add('active-bm');

  // Notif update per seri: aktif bila seri ini tersimpan & tidak dibisukan
  const refreshNotifBtn = () => {
    if (!notifBtn) return;
    const on = isBm && !getNotifMuted().includes(slug);
    notifBtn.innerHTML = ic('bell') + (on ? ' Notif aktif' : ' Notif mati');
    notifBtn.classList.toggle('off', !on);
  };
  refreshNotifBtn();
  if (notifBtn) notifBtn.onclick = () => {
    if (!isBm) { showToast('Simpan Favorit dulu untuk menerima notif update', 2400); return; }
    const muted = getNotifMuted();
    const i = muted.indexOf(slug);
    if (i >= 0) { muted.splice(i, 1); showToast('Notif update diaktifkan', 2000); }
    else { muted.push(slug); showToast('Notif update dimatikan untuk komik ini', 2000); }
    setNotifMuted(muted);
    refreshNotifBtn();
  };

  bmBtn.onclick = () => {
    let list = getBms();
    if (isBm) {
      list = list.filter(b => b.slug !== slug);
      bmBtn.innerHTML = ic('bookmark') + ' Simpan Favorit';
      bmBtn.classList.remove('active-bm');
      showToast('Dihapus dari Library', 2000);
    } else {
      list.unshift({ slug, title: d.title, img: d.img, score: d.score, type: d.type, totalCh: (d.chapters || []).length });
      bmBtn.innerHTML = ic('check') + ' Tersimpan';
      bmBtn.classList.add('active-bm');
      showToast('Disimpan ke Library', 2000);
    }
    isBm = !isBm;
    try { localStorage.setItem('kz_bookmarks', JSON.stringify(list)); } catch {}
    refreshNotifBtn();
  };
  const chaptersArr = d.chapters || [];
  if (!chaptersArr.length) {
    readBtn.textContent = 'Tidak Ada Chapter';
    readBtn.disabled = true;
    readBtn.style.opacity = '.4';
  } else {
    const hist = getHistory().find(x => x.mangaSlug === slug);
    const hIdx = hist ? chaptersArr.findIndex(c => c.slug === hist.chapterSlug) : -1;
    if (hIdx >= 0) {
      // Chapter terakhir selesai dibaca (sampai bawah) & masih ada yang lebih
      // baru → lanjut ke chapter berikutnya; kalau berhenti di tengah, buka lagi chapter itu
      const target = (hist.done && hIdx > 0) ? hIdx - 1 : hIdx;
      readBtn.innerHTML = ic('play') + ` Lanjut Baca ${chaptersArr[target].title || 'Chapter'}`;
      readBtn.onclick = () => openReader(chaptersArr[target].slug, d.title);
    } else {
      // Daftar chapter terbaru-dulu: chapter awal ada di index terakhir
      readBtn.innerHTML = ic('book') + ' Baca Chapter Awal';
      readBtn.onclick = () => openReader(chaptersArr[chaptersArr.length - 1].slug, d.title);
    }
  }
  root.querySelectorAll('.d-gtag').forEach(t => t.addEventListener('click', () =>
    loadGenre(t.dataset.gslug, t.dataset.gname, 1)));

  _curChapters = (d.chapters || []).map(c => ({ slug: c.slug, title: c.title, date: c.date, rdate: c.rdate, thumb: c.thumb, ts: c.ts }));
  _curTitle = d.title;
  _curImg = d.img;
  _curMangaSlug = slug;
  // tandai tombol download untuk chapter yg sudah tersimpan offline
  markDownloadedButtons();
  // update total chapter di bookmark (untuk progress bar library)
  try {
    const bl = getBmsGlobal();
    const b = bl.find(x => x.slug === slug);
    const tc = (d.chapters || []).length;
    if (b && b.totalCh !== tc) { b.totalCh = tc; localStorage.setItem('kz_bookmarks', JSON.stringify(bl)); }
  } catch {}
  // muat rekomendasi komik mirip (berdasar genre)
  loadSimilar(slug, d.genres || []);
  // Daftar chapter dari server bisa belum lengkap (disusun bertahap dari
  // sumber yang lagi rusak) — perdalam diam-diam selama halaman ini dibuka.
  deepenDetailChapters(slug, d);
}

/* Perdalam daftar chapter di latar belakang: selama halaman detail komik
   ini masih dibuka dan chapter paling awal belum ketemu, ambil ulang data
   komik beberapa kali (server melanjutkan penyusunan daftarnya di antara
   panggilan) lalu gabungkan + gambar ulang daftarnya di tempat. Berhenti
   saat sudah sampai chapter 1, saat tidak ada kemajuan, atau saat
   pengunjung pindah halaman. */
async function deepenDetailChapters(slug, d) {
  const numOf = (c) => {
    const m = /(\d+(?:\.\d+)?)/.exec(c?.title || '');
    return m ? parseFloat(m[1]) : null;
  };
  let stale = 0;
  for (let attempt = 1; attempt <= 6; attempt++) {
    const nums = _curChapters.map(numOf).filter(n => n != null);
    const minN = nums.length ? Math.min(...nums) : Infinity;
    if (minN <= 1) return;
    await new Promise(r => setTimeout(r, 5000));
    if (_curMangaSlug !== slug || !$('ch-list')) return;
    const nd = await api(`${PROXY}/api/manga/${encodeURIComponent(slug)}?d=${attempt}`, 30000);
    if (_curMangaSlug !== slug || !$('ch-list')) return;
    if (!nd?.chapters?.length) { if (++stale >= 2) return; continue; }
    const merged = new Map();
    for (const c of nd.chapters) merged.set(c.slug, { slug: c.slug, title: c.title, date: c.date, rdate: c.rdate, thumb: c.thumb, ts: c.ts });
    for (const c of _curChapters) if (!merged.has(c.slug)) merged.set(c.slug, c);
    const arr = [...merged.values()].sort((a, b) => (numOf(b) ?? 0) - (numOf(a) ?? 0));
    if (arr.length <= _curChapters.length) { if (++stale >= 2) return; continue; }
    stale = 0;
    _curChapters = arr;
    $('ch-list').innerHTML = buildChapterList(_curChapters, { slug, title: d.title, img: d.img });
    markDownloadedButtons();
    // Perbaiki tombol baca + angka statistik mengikuti daftar yang membesar
    const readBtn = $('d-read-btn');
    if (readBtn && (readBtn.disabled || (readBtn.textContent || '').includes('Baca Chapter Awal'))) {
      readBtn.disabled = false;
      readBtn.style.opacity = '';
      readBtn.innerHTML = ic('book') + ' Baca Chapter Awal';
      readBtn.onclick = () => openReader(_curChapters[_curChapters.length - 1].slug, d.title);
    }
    document.querySelectorAll('#detail-root .d-stat').forEach(st => {
      if ((st.querySelector('.d-lbl-s')?.textContent || '') === 'Chapter') {
        const v = st.querySelector('.d-val');
        if (v) v.textContent = _curChapters.length;
      }
    });
  }
}

// Rekomendasi: komik dengan genre sama, urut rating tertinggi
async function loadSimilar(curSlug, genres) {
  const sec = $('similar-section'), grid = $('similar-grid');
  if (!sec || !grid) return;
  if (!genres.length) { sec.classList.add('hidden'); return; }
  grid.innerHTML = SKEL_CARD.repeat(6);
  try {
    const seen = new Set([curSlug]);
    const items = [];
    for (const g of genres.slice(0, 2)) {
      const r = await api(`${PROXY}/api/list?page=1&order=score&genre=${encodeURIComponent(g)}`);
      for (const m of (r?.items || [])) {
        if (!seen.has(m.slug)) { seen.add(m.slug); items.push(m); }
        if (items.length >= 12) break;
      }
      if (items.length >= 12) break;
    }
    if (!items.length) { sec.classList.add('hidden'); return; }
    sec.classList.remove('hidden');
    renderCards('similar-grid', items);
  } catch { sec.classList.add('hidden'); }
}

function dRow(l, v) {
  if (!v || v === '-') return '';
  return `<div class="d-row"><span class="d-rl">${esc(l)}</span><span class="d-rv">${esc(v)}</span></div>`;
}

/* Slot iklan placeholder — banner seragam 16:2 (pola Shinigami).
   Blok berisi n banner: di reader Shinigami ada 7 banner sebelum
   halaman pertama dan 2 banner sebelum kolom komentar. */
const adBlock = (n = 1) => `<div class="ad-block">${Array(n).fill(
  `<div class="ad-box ad-728">Slot iklan tersedia. <a href="mailto:dknimelol@gmail.com">Hubungi dknimelol@gmail.com</a></div>`
).join('')}</div>`;

// Chapter list ala Shinigami: terbaru dulu, grid 2 kolom simetris,
// 100 per muat + "Muat lebih banyak", cari + urutkan Terbaru/Terlama.
let _chUi = { slug: '', order: 'desc', shown: 100, q: '' };
let _chAll = [];
let _chManga = null;

function buildChapterList(chapters, manga) {
  _chAll = chapters || [];
  if (manga) _chManga = manga;
  const slug = (manga && manga.slug) || '';
  if (_chUi.slug !== slug) _chUi = { slug, order: 'desc', shown: 100, q: '' };
  if (!_chAll.length) return `<div class="ch-empty">${ic('inbox')} Belum ada chapter tersedia.</div>`;
  return renderChItems();
}

function renderChItems() {
  const q = _chUi.q.trim().toLowerCase().replace(/^chapter\s*/, '');
  let list = _chAll;
  if (q) list = list.filter(c => (c.title || '').toLowerCase().replace('chapter ', '').includes(q));
  if (_chUi.order === 'asc') list = [...list].reverse();
  const total = list.length;
  const vis = list.slice(0, _chUi.shown);
  if (!vis.length) return `<div class="ch-empty">${ic('inbox')} Chapter tidak ditemukan.</div>`;
  const img = (_chManga && _chManga.img) || '';
  const thumbErr = img ? `this.onerror=null;this.src='${esc(img)}'` : `this.style.visibility='hidden'`;
  const item = (c) => {
    const src = c.thumb || `${PROXY}/api/chapter-thumb/${c.slug}`;
    const isNew = c.ts && (Date.now() - c.ts < 2 * 24 * 3600 * 1000);
    return `
    <div class="ch-item" data-ch="${esc(c.slug)}">
      <span class="ch-thumb-wrap"><img class="ch-thumb" src="${esc(src)}" alt="" loading="lazy" onerror="${thumbErr}">${isNew ? '<span class="ch-badge">Baru</span>' : ''}</span>
      <div class="ch-txt">
        <span class="ch-num">${esc(c.title || 'Chapter')}</span>
        <span class="ch-date">${c.rdate ? 'Rilis ' + esc(c.rdate) : esc(c.date || '')}</span>
      </div>
      <button class="ch-dl-btn" data-dl="${esc(c.slug)}" title="Download untuk dibaca offline">${ic('download')}</button>
    </div>`;
  };
  return `<div class="ch-grid">${vis.map(item).join('')}</div>` +
    (total > vis.length ? `<button class="ch-more" id="ch-more">Muat lebih banyak <b>${vis.length} / ${total}</b></button>` : '');
}

function refreshChList() {
  const el = $('ch-list');
  if (el) { el.innerHTML = renderChItems(); markDownloadedButtons(); }
}

// Delegated: chapter range tabs + chapter items
document.addEventListener('input', e => {
  if (e.target.id !== 'ch-q') return;
  _chUi.q = e.target.value;
  _chUi.shown = 100;
  refreshChList();
});

document.addEventListener('click', e => {
  const sortBtn = e.target.closest('#ch-sort');
  if (sortBtn) {
    _chUi.order = _chUi.order === 'desc' ? 'asc' : 'desc';
    _chUi.shown = 100;
    const lbl = $('ch-sort-lbl');
    if (lbl) lbl.textContent = _chUi.order === 'desc' ? 'Terbaru' : 'Terlama';
    refreshChList();
    return;
  }
  const moreBtn = e.target.closest('#ch-more');
  if (moreBtn) { _chUi.shown += 100; refreshChList(); return; }
  const tab = e.target.closest('.ch-range-btn');
  if (tab) {
    const key = tab.dataset.rkey, idx = tab.dataset.ridx;
    document.querySelectorAll(`[id^="chr-${key}-"]`).forEach(el => el.classList.add('hidden'));
    $(`chr-${key}-${idx}`)?.classList.remove('hidden');
    const tabBar = document.getElementById(`chrt-${key}`);
    tabBar?.querySelectorAll('.ch-range-btn').forEach((b, i) => b.classList.toggle('active', String(i) === String(idx)));
    return;
  }
  const item = e.target.closest('.ch-item');
  if (item?.dataset.ch) openReader(item.dataset.ch, _curTitle);
});

/* ─────────────────────────────────────────────────────
   READER
───────────────────────────────────────────────────── */
let _curChapters = [];
let _curTitle = '';
let _curImg = '';
let _curMangaSlug = '';
let _rChIdx = 0;
let _chReadCount = parseInt(localStorage.getItem('kz_ch_read') || '0');

/** Tandai chapter terakhir yang dibaca sebagai selesai (scroll sampai bawah).
 *  Dipakai tombol "Lanjut Baca" di halaman detail untuk melompat ke chapter
 *  berikutnya, bukan mengulang chapter yang sudah tamat dibaca. */
function markChapterDone() {
  if (!_curMangaSlug) return;
  const h = getHistory();
  const e = h.find(x => x.mangaSlug === _curMangaSlug);
  if (e && !e.done) {
    e.done = true;
    try { localStorage.setItem('kz_history', JSON.stringify(h)); } catch { }
  }
}

/* Auto-next: saat scroll mentok di paling bawah reader, otomatis lanjut ke
   chapter berikutnya setelah jeda singkat (bisa dibatalkan dengan scroll balik
   ke atas). Tombol next manual tetap ada. */
let _rAutoTimer = null;
let _rMaxScroll = 0;

function readerAutoNext() {
  if (curPg !== 'reader' || _rChIdx <= 0) return; // tidak ada chapter berikutnya
  if (!$('reader-pages').querySelector('.r-page img')) return; // gambar belum termuat
  _rMaxScroll = Math.max(_rMaxScroll, window.scrollY);
  // Butuh scroll sungguhan dulu — mencegah auto-next berantai di chapter pendek
  if (_rMaxScroll <= 200) return;
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 80;
  if (atBottom) {
    if (_rAutoTimer) return;
    showToast('Lanjut ke chapter berikutnya…', 500);
    _rAutoTimer = setTimeout(() => {
      _rAutoTimer = null;
      hideToast(); // hilang tepat saat pindah chapter
      goReaderChapter(-1);
    }, 1500);
  } else if (_rAutoTimer) {
    clearTimeout(_rAutoTimer);
    _rAutoTimer = null;
  }
}

async function openReader(chSlug, title, opts = {}) {
  if (!chSlug) return;
  const isReload = !!opts.isReload;
  navigate('reader');
  setUrl(`/chapter/${chSlug}`);

  const pages = $('reader-pages');
  pages.innerHTML = SKEL_READER;

  // If _curChapters is empty (opened from history/cards without visiting detail),
  // the chapter response carries the manga's chapter list + metadata — no guessing.
  let chData = null;
  const chapterApiUrl = `${PROXY}/api/chapter?slug=${encodeURIComponent(chSlug)}`;
  if (!_curChapters.length && chSlug) {
    chData = await api(chapterApiUrl, 60000);
    if (chData?.chapters?.length) {
      _curChapters = chData.chapters.map(c => ({ slug: c.slug, title: c.title, date: c.date }));
      _curMangaSlug = chData.mangaSlug || '';
      if (!_curTitle) _curTitle = chData.mangaTitle || title || '';
      if (!_curImg) _curImg = chData.img || '';
    }
  }

  _rChIdx = _curChapters.findIndex(c => c.slug === chSlug);
  if (_rChIdx < 0) _rChIdx = 0;

  const ch = _curChapters[_rChIdx] || { slug: chSlug, title: 'Chapter' };
  const fullTitle = `${title || _curTitle || ''} ${ch.title || ''}`.trim();
  $('r-title').textContent = `${title || _curTitle || ''} — ${ch.title || 'Chapter'}`;
  setUrl(`/chapter/${chSlug}`, fullTitle, `Baca ${fullTitle} bahasa Indonesia gratis di KomikZone!`, _curImg);

  if (_curMangaSlug && ch.slug) {
    saveHistory(_curMangaSlug, _curTitle, _curImg, ch.slug, ch.title || 'Chapter');
    if (!isReload) bumpReadStat();
  }

  // Counter 15 chapter (reload tidak dihitung sebagai baca chapter baru)
  if (!isReload) {
    _chReadCount++;
    try { localStorage.setItem('kz_ch_read', _chReadCount.toString()); } catch { }
    if (_chReadCount % 15 === 0) showTrakteerPopup();
  }

  pages.innerHTML = SKEL_READER;

  let d = chData || await api(chapterApiUrl, 60000);
  if (!d) {
    // One retry after a short pause: upstream has been flaky since
    // Shinigami's migration — a single transient 502/timeout must not
    // dead-end the reader at "Gambar tidak tersedia".
    await new Promise(r => setTimeout(r, 1500));
    d = await api(chapterApiUrl, 60000);
  }
  let imgs = d?.images || [];

  // Prioritaskan versi offline (IndexedDB) jika chapter ini sudah didownload
  let isOffline = false;
  try {
    const offImgs = await getOfflineImages(chSlug);
    if (offImgs) { imgs = offImgs; isOffline = true; }
  } catch {}

  if (!imgs.length) {
    pages.innerHTML = `<div class="reader-error">
      <span class="ei">${ic('frown')}</span>
      <h3>Gambar tidak tersedia</h3>
      <p>Chapter ini belum bisa dimuat. Coba lagi atau pilih chapter lain.</p>
      <div style="display:flex;gap:.75rem;justify-content:center;flex-wrap:wrap">
        <button class="btn-primary" onclick="openReader('${esc(chSlug)}','${esc(title || _curTitle || '')}')">${ic('refresh')} Coba Lagi</button>
        <button class="btn-primary" style="background:transparent;color:inherit" onclick="navigate('detail')">← Kembali ke Detail</button>
      </div>
    </div>`;
    return;
  }

  // Tidak ada iklan sebelum halaman pertama maupun di tengah chapter, agar
  // aluran baca tidak terganggu. Iklan hanya ada sebelum kolom komentar.
  let pagesHtml = '';
  imgs.forEach((src, i) => {
    pagesHtml += `<div class="r-page">
      <img src="${esc(saverUrl(src))}" alt="Halaman ${i + 1}" loading="${i < 3 ? 'eager' : 'lazy'}">
    </div>`;
  });
  pages.innerHTML = pagesHtml;
  applyBrightness();
  if (isOffline) {
    $('r-title').insertAdjacentHTML('beforeend', ' ' + ic('download'));
    $('r-title').title = 'Dibaca dari penyimpanan offline';
  }

  // Iklan sebelum komentar: blok 2 banner (pola comment-1 Shinigami)
  pages.insertAdjacentHTML('beforeend', adBlock(2));



  // Placeholder while each image loads; swap to error msg on failure
  let loaded = 0;
  pages.querySelectorAll('.r-page img').forEach(img => {
    const pageEl = img.parentElement;
    img.addEventListener('load', () => { loaded++; img.classList.add('loaded'); });
    img.addEventListener('error', () => {
      img.remove();
      pageEl.innerHTML = `<div class="r-page-err" data-retry="${esc(img.src)}">${ic('alert')} Gagal memuat halaman ini. <span class="r-retry" role="button">Coba lagi</span></div>`;
    });
  });

  updateReaderNav();
  updateAutoNextBtn();
  setupAutoNext();
  if (_rAutoTimer) { clearTimeout(_rAutoTimer); _rAutoTimer = null; }
  _rMaxScroll = 0;
  if (opts.keepPageIdx != null) {
    // Reload: kembalikan posisi baca ke halaman semula
    requestAnimationFrame(() => restoreReaderPage(opts.keepPageIdx));
  } else {
    window.scrollTo({ top: 0 });
  }
}

/* Kembalikan posisi baca ke halaman ke-idx setelah reload chapter */
function restoreReaderPage(idx) {
  const el = document.querySelectorAll('#reader-pages .r-page')[idx];
  if (!el) { window.scrollTo({ top: 0 }); return; }
  const go = () => {
    const y = el.getBoundingClientRect().top + window.scrollY - 70; // di bawah toolbar
    window.scrollTo({ top: Math.max(0, y) });
  };
  go();
  // Sesuaikan sekali lagi saat gambar halaman itu selesai dimuat
  // (tinggi placeholder shimmer bisa berubah)
  const img = el.querySelector('img');
  if (img && !img.complete) img.addEventListener('load', go, { once: true });
}

function updateReaderNav() {
  const n = _curChapters.length;
  // Tampilkan nomor chapter sebenarnya, bukan posisi index
  // (daftar terbaru-dulu: chapter 1 ada di index terakhir)
  const num = (_curChapters[_rChIdx]?.title || '').match(/[\d.]+/);
  const label = num ? `${num[0]} / ${n}` : `${_rChIdx + 1} / ${n}`;
  $('r-ch-info').textContent = label;
  // Daftar chapter terbaru-dulu (idx 0 = chapter terbaru):
  // "Berikutnya" = nomor lebih tinggi = idx-1, "Sebelumnya" = idx+1
  $('r-next-ch').disabled = _rChIdx <= 0;
  $('r-prev-ch').disabled = _rChIdx >= n - 1;

  // Sync floating nav
  const rfnInfo = $('rfn-info');
  const rfnNext = $('rfn-next');
  const rfnPrev = $('rfn-prev');
  if (rfnInfo) rfnInfo.textContent = label;
  if (rfnNext) rfnNext.disabled = _rChIdx <= 0;
  if (rfnPrev) rfnPrev.disabled = _rChIdx >= n - 1;
}

function goReaderChapter(delta) {
  const newIdx = _rChIdx + delta;
  if (newIdx < 0 || newIdx >= _curChapters.length) return;
  if (delta < 0) markChapterDone(); // maju ke chapter berikutnya = chapter ini selesai
  _rChIdx = newIdx;
  const ch = _curChapters[_rChIdx];
  openReader(ch.slug, _curTitle);
}

$('r-back').addEventListener('click', () => { if (_navPushed) history.back(); else navigate('detail'); });
$('r-prev-ch').addEventListener('click', () => goReaderChapter(+1));
$('r-next-ch').addEventListener('click', () => goReaderChapter(-1));

/* ─── Tombol reload chapter: muat ulang tanpa kehilangan posisi baca ─── */
$('r-reload').addEventListener('click', () => {
  let slug = _curChapters[_rChIdx]?.slug;
  if (!slug) {
    const m = location.pathname.match(/^\/chapter\/([^/]+)$/);
    slug = m?.[1];
  }
  if (!slug) { showToast('Chapter belum dimuat', 2000); return; }
  // Catat halaman yang sedang dibaca (berdasar posisi scroll)
  const pages = document.querySelectorAll('#reader-pages .r-page');
  let idx = 0;
  pages.forEach((p, i) => {
    if (p.getBoundingClientRect().top <= 90) idx = i; // 90px = di bawah toolbar
  });
  showToast('Memuat ulang chapter...', 1500);
  openReader(slug, _curTitle, { isReload: true, keepPageIdx: pages.length ? idx : null });
});
$('rs-dl')?.addEventListener('click', () => {
  const ch = _curChapters[_rChIdx];
  if (!ch?.slug) { showToast('Chapter belum dimuat', 2000); return; }
  downloadChapter(
    { slug: _curMangaSlug, title: _curTitle, img: _curImg },
    { slug: ch.slug, title: ch.title },
    null
  );
});

/* ─── Kontrol kecerahan reader ─── */
let _brightness = parseInt(localStorage.getItem('kz_brightness') || '100');
function applyBrightness() {
  document.querySelectorAll('#reader-pages img').forEach(img => {
    img.style.filter = _brightness >= 100 ? '' : `brightness(${_brightness / 100})`;
  });
  const s = $('bright-slider'), v = $('bright-val');
  if (s) s.value = _brightness;
  if (v) v.textContent = _brightness + '%';
}
$('r-settings')?.addEventListener('click', e => {
  e.stopPropagation();
  setChlist(false);
  $('reader-settings-pop')?.classList.toggle('hidden');
});
$('bright-slider')?.addEventListener('input', e => {
  _brightness = parseInt(e.target.value);
  try { localStorage.setItem('kz_brightness', String(_brightness)); } catch {}
  applyBrightness();
});

/* ─── Mode hemat data: gambar dikompres via /api/img-low ─── */
let _saver = localStorage.getItem('kz_saver') === '1';
function saverUrl(src) {
  if (!_saver || !src || src.startsWith('blob:') || src.startsWith('data:')) return src;
  return `${PROXY}/api/img-low?url=${encodeURIComponent(src)}`;
}
function syncSaverToggle() {
  const t = $('saver-toggle');
  if (t) t.checked = _saver;
}
$('saver-toggle')?.addEventListener('change', e => {
  _saver = e.target.checked;
  try { localStorage.setItem('kz_saver', _saver ? '1' : '0'); } catch {}
  showToast(_saver ? 'Mode hemat data AKTIF — gambar dimuat versi ringan' : 'Mode hemat data mati — kualitas penuh', 2200);
});
syncSaverToggle();
document.addEventListener('click', e => {
  if (!e.target.closest('#reader-settings-pop') && !e.target.closest('#r-settings')) {
    $('reader-settings-pop')?.classList.add('hidden');
  }
});

/* ─── Popup daftar chapter di reader ─── */
function setChlist(open) {
  $('chlist-pop')?.classList.toggle('hidden', !open);
  // kunci scroll halaman belakang agar pull-to-refresh tidak ke-trigger
  document.body.style.overflow = open ? 'hidden' : '';
}
function renderChListPop(filter = '') {
  const wrap = $('chlist-items');
  if (!wrap) return;
  const q = filter.trim().toLowerCase();
  const curSlug = _curChapters[_rChIdx]?.slug;
  const items = _curChapters.filter(c => !q || (c.title || '').toLowerCase().includes(q));
  wrap.innerHTML = items.map(c => `
    <div class="chlist-item${c.slug === curSlug ? ' active' : ''}" data-ch="${esc(c.slug)}">
      <span>${esc(c.title || 'Chapter')}${c.slug === curSlug ? ' ' + ic('arrowleft') : ''}</span>
      <span class="chlist-date">${esc(c.date || '')}</span>
    </div>`).join('') || `<div class="notif-empty">Tidak ketemu</div>`;
  // scroll ke chapter aktif
  const act = wrap.querySelector('.chlist-item.active');
  if (act && !q) act.scrollIntoView({ block: 'center' });
}
$('r-chlist')?.addEventListener('click', e => {
  e.stopPropagation();
  const willOpen = $('chlist-pop')?.classList.contains('hidden');
  if (willOpen) {
    $('reader-settings-pop')?.classList.add('hidden');
    const q = $('chlist-q');
    if (q) q.value = '';
    renderChListPop();
  }
  setChlist(willOpen);
});
$('chlist-q')?.addEventListener('input', e => renderChListPop(e.target.value));
$('chlist-items')?.addEventListener('click', e => {
  const it = e.target.closest('.chlist-item');
  if (!it?.dataset.ch) return;
  setChlist(false);
  const idx = _curChapters.findIndex(c => c.slug === it.dataset.ch);
  if (idx < 0 || idx === _rChIdx) return;
  if (idx < _rChIdx) markChapterDone(); // maju = chapter ini selesai
  _rChIdx = idx;
  openReader(it.dataset.ch, _curTitle);
});
// tutup popup chapter saat klik di luar
document.addEventListener('click', e => {
  if (!e.target.closest('#chlist-pop') && !e.target.closest('#r-chlist')) {
    setChlist(false);
  }
});

/* ─── Auto-lanjut chapter berikutnya ─── */
let _autoNext = localStorage.getItem('kz_autonext') === '1';
let _autoNextTimer = null;
let _autoNextObs = null;
function updateAutoNextBtn() {
  const t = $('autonext-toggle');
  if (t) t.checked = _autoNext;
}
function setupAutoNext() {
  if (_autoNextObs) { _autoNextObs.disconnect(); _autoNextObs = null; }
  if (_autoNextTimer) { clearTimeout(_autoNextTimer); _autoNextTimer = null; }
  if (!_autoNext) return;
  if (_rChIdx <= 0) return; // sudah chapter terbaru, tidak ada berikutnya
  const pages = document.querySelectorAll('#reader-pages .r-page');
  const last = pages[pages.length - 1];
  if (!last) return;
  _autoNextObs = new IntersectionObserver(entries => {
    if (entries[0].isIntersecting && !_autoNextTimer) {
      _autoNextTimer = setTimeout(() => {
        _autoNextTimer = null;
        if (!_autoNext) return;
        showToast('Lanjut ke chapter berikutnya...', 1500);
        goReaderChapter(-1);
      }, 1500);
    } else if (!entries[0].isIntersecting && _autoNextTimer) {
      clearTimeout(_autoNextTimer); _autoNextTimer = null;
    }
  }, { threshold: 0.7 });
  _autoNextObs.observe(last);
}
$('autonext-toggle')?.addEventListener('change', e => {
  _autoNext = e.target.checked;
  try { localStorage.setItem('kz_autonext', _autoNext ? '1' : '0'); } catch {}
  setupAutoNext();
  showToast(_autoNext ? 'Auto-lanjut AKTIF' : 'Auto-lanjut mati', 1800);
});
syncSaverToggle();
updateAutoNextBtn();

// Retry a single failed reader page
$('reader-pages').addEventListener('click', e => {
  const errBox = e.target.closest('.r-page-err');
  if (!errBox) return;
  const src = errBox.dataset.retry;
  errBox.innerHTML = `<img src="${esc(src)}" alt="Halaman">`;
  const img = errBox.querySelector('img');
  img.addEventListener('error', () => {
    errBox.innerHTML = `<div class="r-page-err" data-retry="${esc(src)}">${ic('alert')} Gagal memuat halaman ini. <span class="r-retry" role="button">Coba lagi</span></div>`;
  });
});

let _rFitWide = false;
$('rs-fit')?.addEventListener('click', () => {
  _rFitWide = !_rFitWide;
  $('reader-pages').classList.toggle('wide', _rFitWide);
  $('rs-fit').classList.toggle('active', _rFitWide);
  $('rs-fit').textContent = _rFitWide ? '⇔ Kompak' : '⇔ Lebar';
});

/* ─────────────────────────────────────────────────────
   READER FLOATING NAV — auto-hide on scroll, tap to show
───────────────────────────────────────────────────── */
(function () {
  const floatnav = $('reader-floatnav');
  if (!floatnav) return;

  let _rfnHideTimer = null;
  let _rfnLastY = 0;
  let _rfnHidden = false;

  function rfnShow() {
    clearTimeout(_rfnHideTimer);
    floatnav.classList.remove('rfn-hidden');
    _rfnHidden = false;
    // Auto-hide lagi setelah 3 detik tanpa interaksi
    _rfnHideTimer = setTimeout(rfnHide, 3000);
  }

  function rfnHide() {
    clearTimeout(_rfnHideTimer);
    floatnav.classList.add('rfn-hidden');
    _rfnHidden = true;
  }

  // Sembunyikan saat scroll, tampilkan kembali saat scroll berhenti sebentar
  window.addEventListener('scroll', () => {
    if (curPg !== 'reader') return;
    const y = window.scrollY;
    const dy = y - _rfnLastY;
    _rfnLastY = y;
    // Langsung sembunyikan saat user mulai scroll ke bawah
    if (dy > 4) {
      clearTimeout(_rfnHideTimer);
      if (!_rfnHidden) rfnHide();
    } else if (dy < -4) {
      // Scroll ke atas → tampilkan
      rfnShow();
    }
  }, { passive: true });

  // Tap / klik mana saja di layar (di luar floatnav) → tampilkan
  document.addEventListener('click', e => {
    if (curPg !== 'reader') return;
    if (floatnav.contains(e.target)) return; // klik di floatnav sendiri, jangan reset
    rfnShow();
  }, true);

  // Touch tap di layar → tampilkan
  document.addEventListener('touchend', e => {
    if (curPg !== 'reader') return;
    if (floatnav.contains(e.target)) return;
    rfnShow();
  }, { passive: true });

  // Hover di atas floatnav → tahan tampil
  floatnav.addEventListener('mouseenter', () => clearTimeout(_rfnHideTimer));
  floatnav.addEventListener('mouseleave', () => {
    if (curPg === 'reader') _rfnHideTimer = setTimeout(rfnHide, 2000);
  });

  // Floating nav buttons
  $('rfn-home')?.addEventListener('click', () => navigate('home'));
  $('rfn-prev')?.addEventListener('click', () => { goReaderChapter(+1); rfnShow(); });
  $('rfn-next')?.addEventListener('click', () => { goReaderChapter(-1); rfnShow(); });

  // Expose show untuk dipanggil saat reader dibuka
  window._rfnShow = rfnShow;
  window._rfnHide = rfnHide;
})();

/* ─────────────────────────────────────────────────────
   SEARCH
───────────────────────────────────────────────────── */
let _st = null;

$('q').addEventListener('input', () => {
  clearTimeout(_st);
  const v = $('q').value.trim();
  if (v.length < 2) { $('search-drop').classList.remove('open'); return; }
  _st = setTimeout(() => doSearch(v), 450);
});

$('q').addEventListener('focus', () => {
  if ($('q').value.trim().length >= 2) $('search-drop').classList.add('open');
});

// Di dalam aplikasi Android (WebView), ketukan pada area kolom pencarian
// kadang tidak meneruskan fokus ke input sehingga keyboard tidak muncul
// pada pencarian berikutnya — fokuskan eksplisit dari wadahnya, dan tandai
// mode aplikasi supaya CSS bisa mematikan backdrop-filter (pemicu bug IME
// WebView yang dikenal) di navbar.
if (/KomikZoneAndroid/.test(navigator.userAgent)) document.documentElement.classList.add('in-app');
$('nav-search')?.addEventListener('click', e => {
  if (e.target.closest('.search-drop')) return;
  if (document.activeElement !== $('q')) $('q').focus();
});

document.addEventListener('click', e => {
  if (!e.target.closest('.nav-search')) $('search-drop').classList.remove('open');
});

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault(); $('q').focus(); $('q').select();
  }
  if (e.key === 'Escape') {
    $('search-drop').classList.remove('open');
    $('q').blur();
  }
});

async function doSearch(q) {
  const dd = $('search-drop');
  dd.innerHTML = `<div style="padding:.85rem;text-align:center">
    <div class="spin" style="width:22px;height:22px;margin:0 auto"></div></div>`;
  dd.classList.add('open');

  const d = await api(`${PROXY}/api/search?q=${encodeURIComponent(q)}`);
  if (!d) {
    dd.innerHTML = `<div style="padding:.85rem;text-align:center;font-size:.8rem;color:#555">Pencarian gagal. Coba lagi.</div>`;
    return;
  }
  if (!d.items?.length) {
    dd.innerHTML = `<div style="padding:.85rem;text-align:center;font-size:.8rem;color:#555">Tidak ditemukan</div>`;
    return;
  }
  dd.innerHTML = d.items.map(m => `
    <div class="sd-row" data-slug="${esc(m.slug)}">
      ${m.img ? `<img class="sd-img" src="${esc(m.img)}" alt="${esc(m.title)}">` : '<div class="sd-img"></div>'}
      <div style="flex:1;min-width:0">
        <div class="sd-name">${esc(m.title)}</div>
        <div class="sd-sub">${esc(m.type || '')}</div>
      </div>
      ${m.score ? `<div class="sd-sc">${ic('star')} ${esc(m.score)}</div>` : ''}
    </div>`).join('');

  dd.querySelectorAll('.sd-row').forEach(row => row.addEventListener('click', () => {
    dd.classList.remove('open');
    $('q').value = '';
    openDetail(row.dataset.slug);
  }));
}

/* ─────────────────────────────────────────────────────
   NAVIGATION & PAGES
───────────────────────────────────────────────────── */
const PAGE_CONTENT = {
  'disclaimer': {
    title: 'Disclaimer',
    html: `<p>Selamat datang di KomikZone. Dengan mengakses dan menggunakan situs ini, Anda dianggap telah membaca, memahami, dan menyetujui seluruh ketentuan di bawah ini.</p>
<p>Semua komik yang tersedia di KomikZone merupakan <b>preview atau cuplikan</b> dari karya aslinya. Karena proses penerjemahan dilakukan oleh tim sukarela, kemungkinan terdapat kesalahan tata bahasa, penulisan nama tokoh, dan penyimpangan alur cerita. Kami selalu berusaha meningkatkan kualitas terjemahan dari waktu ke waktu. Untuk menikmati versi asli dan terbaik, <b>silakan beli komik resminya</b> jika sudah tersedia di kota atau toko online favorit Anda.</p>
<p>KomikZone <b>tidak menyimpan, tidak meng-host, dan tidak mengunggah</b> berkas komik ke server milik kami sendiri. Seluruh gambar dan isi chapter diambil dari sumber pihak ketiga di luar kendali kami. Kami hanya menyediakan tautan dan antarmuka pembaca agar pengalaman membaca lebih cepat dan nyaman.</p>
<p>Semua merek dagang, logo, karakter, dan hak cipta yang muncul di situs ini adalah milik pemiliknya masing-masing. KomikZone tidak mengklaim kepemilikan atas karya tersebut.</p>
<p>Jika Anda adalah pemilik hak cipta atau perwakilan resmi yang merasa konten tertentu melanggar hak Anda, silakan kirim permohonan <b>takedown</b> melalui email kami. Kami akan menindaklanjuti dan menghapus konten yang dimaksud secepat mungkin setelah verifikasi.</p>
<p>KomikZone <b>tidak bertanggung jawab</b> atas segala kerugian, kesalahan, atau dampak yang timbul dari penggunaan situs ini, termasuk ketersediaan layanan yang sewaktu-waktu dapat berubah tanpa pemberitahuan terlebih dahulu.</p>`
  },
  'privacy': {
    title: 'Privacy Policy',
    html: `<p><i>Terakhir diperbarui: 27 November 2026.</i></p>
<p>Privasi Anda penting bagi kami. Kebijakan ini menjelaskan bagaimana KomikZone menangani data Anda saat mengunjungi dan menggunakan situs kami.</p>
<p><b>Mode tamu (tanpa login):</b> Anda dapat membaca tanpa akun. Fitur seperti Terakhir Dibaca, Library, preferensi tampilan, dan riwayat chapter disimpan sepenuhnya di perangkat Anda menggunakan <i>Local Storage</i> browser dan <b>tidak dikirimkan ke server kami</b>.</p>
<p><b>Masuk dengan Google (opsional):</b> Jika Anda memilih tombol "Masuk dengan Google", Google membagikan nama, alamat email, dan foto profil Anda kepada kami. Bersamaan dengan itu, data bacaan Anda — Library/bookmark, riwayat baca, statistik membaca, dan setelan notifikasi — disimpan di server kami dan dikaitkan dengan akun Anda agar tersinkron di semua perangkat Anda (misalnya saat berganti HP).</p>
<p><b>Penggunaan data:</b> Data akun hanya dipakai untuk menyediakan fitur sinkronisasi dan menampilkan profil Anda di situs ini. Kami <b>tidak menjual</b> data Anda, tidak membagikannya ke pihak ketiga untuk pemasaran, dan tidak menggunakannya untuk iklan. Token sesi login disimpan di Local Storage perangkat Anda dan berlaku maksimal 30 hari.</p>
<p><b>Hak Anda:</b> Anda dapat berhenti sinkronisasi kapan saja dengan tombol "Keluar". Untuk meminta penghapusan seluruh data akun Anda dari server kami, kirim email ke <a href="mailto:dknimelol@gmail.com">dknimelol@gmail.com</a> — permintaan akan kami proses maksimal 7 hari kerja.</p>
<p><b>Konten komik:</b> KomikZone tidak menyimpan berkas komik di server sendiri; seluruh gambar dan isi chapter berasal dari sumber pihak ketiga, sebagaimana dijelaskan pada halaman Disclaimer.</p>
<p><b>Perubahan kebijakan:</b> Kebijakan ini dapat diperbarui sewaktu-waktu; perubahan berlaku sejak dipublikasikan di halaman ini.</p>
<p>Pertanyaan terkait privasi: <a href="mailto:dknimelol@gmail.com">dknimelol@gmail.com</a>.</p>`
  },
  'about': {
    title: 'About KomikZone',
    html: `<p><b>KomikZone</b> adalah platform baca komik online gratis yang menyediakan ribuan judul <b>Manga</b> (Jepang), <b>Manhwa</b> (Korea), dan <b>Manhua</b> (Tiongkok) dalam terjemahan bahasa Indonesia. Kami hadir untuk para pecinta komik tanpa harus repot mencari sumber bacaan yang aman dan nyaman.</p>
<p>Dibangun dengan antarmuka modern dan ringan, KomikZone dirancang agar dapat diakses dengan cepat bahkan pada koneksi internet yang terbatas. Situs kami mendukung <b>PWA</b> sehingga dapat dipasang langsung di layar utama perangkat Anda layaknya aplikasi native, tanpa perlu membuka browser terlebih dahulu.</p>
<p>Beberapa hal yang kami usung: pembaruan chapter setiap hari, katalog komik yang terus bertambah, halaman pembaca yang nyaman dengan mode lebar yang dapat disesuaikan, serta sistem bookmark untuk menyimpan komik favorit Anda.</p>
<p>Kami berkomitmen menjaga pengalaman membaca tetap <b>bebas dari pop-up iklan yang berlebihan</b>. Kami percaya membaca komik seharusnya menyenangkan, bukan penuh gangguan.</p>
<p>KomikZone dibuat dan dikelola oleh <b>Didi Purnomo</b> — Mahasiswa Informatika, UIN K.H. Abdurrahman Wahid Pekalongan. Setiap masukan, laporan bug, dan dukungan dari Anda sangat berarti bagi kelangsungan situs ini. Mari bersama-sama memajukan komunitas pembaca komik di Indonesia!</p>`
  },
  'kontak': {
    title: 'Kontak Kami',
    html: `<p>Kami selalu senang mendengar dari Anda. Jangan ragu menghubungi kami untuk pertanyaan, saran, maupun hal lainnya. Berikut beberapa keperluan yang biasa kami terima:</p>
<ul>
<li><b>Pertanyaan umum &amp; bantuan</b> — cara membaca, masalah pada situs, atau permintaan fitur baru.</li>
<li><b>Laporan bug</b> — beri tahu kami jika ada halaman yang tidak muncul, gambar rusak, atau fitur yang error. Semakin detail penjelasannya, semakin cepat kami memperbaikinya.</li>
<li><b>Permintaan komik</b> — usulkan judul manga, manhwa, atau manhua yang ingin Anda baca bahasa Indonesianya.</li>
<li><b>Permohonan takedown hak cipta</b> — lampirkan bukti kepemilikan agar proses verifikasi berjalan cepat.</li>
</ul>
<p><b>Email:</b> <a href="mailto:dknimelol@gmail.com">dknimelol@gmail.com</a></p>
<p>Tim kami akan berusaha merespons setiap pesan dalam waktu <b>2×24 jam</b> pada hari kerja. Untuk laporan bug, mohon sertakan judul komik, nama chapter, serta jenis perangkat dan browser yang Anda gunakan.</p>
<p>Terima kasih telah menjadi bagian dari KomikZone. Dukungan Anda membuat situs ini terus berkembang. ${ic('coffee')}</p>`
  }
};

function showPage(id) {
  const data = PAGE_CONTENT[id];
  if (!data) return;
  const t = $('text-page-title');
  const c = $('text-page-content');
  if (t) t.textContent = data.title;
  if (c) c.innerHTML = data.html;
  setUrl(`/p/${id}`, data.title);
  navigate('page');
}

function navigate(name) {
  if (name === curPg && name !== 'detail' && name !== 'reader' && name !== 'genreview' && name !== 'page') return;
  // pastikan tidak ada popup yang mengunci scroll tertinggal terbuka
  document.body.style.overflow = '';
  $$('.pg').forEach(p => p.classList.remove('active'));
  $(`pg-${name}`)?.classList.add('active');

  const reading = name === 'reader';
  const bnav = document.querySelector('.bnav');
  if (bnav) bnav.style.display = reading ? 'none' : '';
  document.querySelector('.navbar').style.display = reading ? 'none' : '';
  $('main').style.paddingTop = reading ? '0' : '';

  // Toggle floating nav visibility (body class drives CSS display)
  document.body.classList.toggle('in-reader', reading);
  if (reading) {
    // Tampilkan floating nav saat masuk reader, lalu auto-hide setelah 3 detik
    window._rfnShow?.();
  } else {
    window._rfnHide?.();
  }

  $$('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
  curPg = name;
  window.scrollTo({ top: 0 });
  $('mmenu')?.classList.remove('open');

  // Refresh "Terakhir Dibaca" setiap kali kembali ke home (history tersimpan saat baca)
  if (name === 'home') renderHistory();

  if (name === 'explore' && !$('exp-grid').children.length) loadExplore(1);
  if (name === 'top' && !$('top-grid').children.length) loadTop(1);
  if (name === 'schedule' && !$('sch-grid').children.length) loadSchedule();
  if (name === 'allseries' && !$('all-grid').children.length) loadAllSeries(1);
  if (name === 'genre' && !$('genre-grid').children.length) buildGenreTiles();
  if (name === 'library') renderLibrary();
  if (name === 'profile' || name === 'settings') window.__kzRenderProfile?.();
  if (name === 'aura') window.__kzRenderAura?.();

  // URL + judul tab untuk halaman utama (detail/reader/genre diatur sendiri)
  if (PAGE_PATHS[name]) setUrl(PAGE_PATHS[name].path, PAGE_PATHS[name].title);
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-nav]');
  if (!a) return;
  e.preventDefault();
  navigate(a.dataset.nav);
});

$('hamburger').addEventListener('click', () => { $('mmenu').classList.toggle('open'); });

$('notice-close').addEventListener('click', () => { $('notice-bar').classList.add('gone'); });

const isMobile = () => window.innerWidth <= 768;

window.addEventListener('scroll', () => {
  $('navbar').classList.toggle('solid', scrollY > 40);
  if (isMobile()) {
    $('btt').classList.toggle('show', scrollY > 300);
  } else {
    $('btt').classList.remove('show');
  }
  readerAutoNext();
});
$('btt').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

/* ─────────────────────────────────────────────────────
   TRAKTEER POPUP
───────────────────────────────────────────────────── */
function showTrakteerPopup() {
  const popup = $('trakteer-popup');
  if (popup) {
    popup.classList.add('show');
    let timeLeft = 5;
    const closeBtn = $('popup-close');
    if (closeBtn) closeBtn.textContent = `Tutup (${timeLeft})`;
    
    const timer = setInterval(() => {
      timeLeft--;
      if (closeBtn) closeBtn.textContent = `Tutup (${timeLeft})`;
      if (timeLeft <= 0) {
        clearInterval(timer);
        popup.classList.remove('show');
      }
    }, 1000);
    
    popup.dataset.timer = timer;
  }
}

function initPopup() {
  const popup = $('trakteer-popup');
  if (!popup) return;

  const KEY = 'kz_popup_last';
  const DAY = 24 * 60 * 60 * 1000;
  let last = 0;
  try { last = +(localStorage.getItem(KEY) || 0); } catch {}
  if (Date.now() - last < DAY) return;

  setTimeout(() => {
    showTrakteerPopup();
    try { localStorage.setItem(KEY, String(Date.now())); } catch {}
  }, 3000);

  const hide = () => {
    popup.classList.remove('show');
    if (popup.dataset.timer) {
      clearInterval(popup.dataset.timer);
      delete popup.dataset.timer;
    }
  };
  $('popup-close')?.addEventListener('click', hide);
  $('popup-btn')?.addEventListener('click', hide);
  popup.addEventListener('click', e => { if (e.target === popup) hide(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
}

/* ─────────────────────────────────────────────────────
   DOWNLOAD OFFLINE (IndexedDB)
   Simpan gambar chapter sebagai blob agar bisa dibaca tanpa internet.
───────────────────────────────────────────────────── */
function idbReq(req) {
  return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
}

const DL = {
  _dbp: null,
  open() {
    if (!this._dbp) {
      this._dbp = new Promise((resolve, reject) => {
        const req = indexedDB.open('komikzone-offline', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'chapterSlug' });
          if (!db.objectStoreNames.contains('pages')) db.createObjectStore('pages', { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return this._dbp;
  },
  async _tx(store, mode) {
    const db = await this.open();
    return db.transaction(store, mode);
  },
  async isDownloaded(chSlug) {
    try {
      const tx = await this._tx('meta', 'readonly');
      return !!(await idbReq(tx.objectStore('meta').get(chSlug)));
    } catch { return false; }
  },
  async saveChapter(meta, blobs) {
    const tx1 = await this._tx('meta', 'readwrite');
    tx1.objectStore('meta').put(meta);
    await new Promise((res, rej) => { tx1.oncomplete = res; tx1.onerror = () => rej(tx1.error); });
    const tx2 = await this._tx('pages', 'readwrite');
    const st = tx2.objectStore('pages');
    blobs.forEach((blob, i) => st.put({ id: `${meta.chapterSlug}#${i}`, chapterSlug: meta.chapterSlug, idx: i, blob }));
    await new Promise((res, rej) => { tx2.oncomplete = res; tx2.onerror = () => rej(tx2.error); });
  },
  async getMeta(chSlug) {
    try {
      const tx = await this._tx('meta', 'readonly');
      return await idbReq(tx.objectStore('meta').get(chSlug));
    } catch { return null; }
  },
  async getPages(chSlug, count) {
    const tx = await this._tx('pages', 'readonly');
    const st = tx.objectStore('pages');
    const out = [];
    for (let i = 0; i < count; i++) out.push(await idbReq(st.get(`${chSlug}#${i}`)));
    return out;
  },
  async list() {
    try {
      const tx = await this._tx('meta', 'readonly');
      return await idbReq(tx.objectStore('meta').getAll());
    } catch { return []; }
  },
  async remove(chSlug) {
    const tx1 = await this._tx('meta', 'readwrite');
    tx1.objectStore('meta').delete(chSlug);
    await new Promise((res, rej) => { tx1.oncomplete = res; tx1.onerror = () => rej(tx1.error); });
    const tx2 = await this._tx('pages', 'readwrite');
    const st = tx2.objectStore('pages');
    const keys = await idbReq(st.getAllKeys());
    keys.filter(k => String(k).startsWith(chSlug + '#')).forEach(k => st.delete(k));
    await new Promise((res, rej) => { tx2.oncomplete = res; tx2.onerror = () => rej(tx2.error); });
  },
  async clear() {
    for (const s of ['meta', 'pages']) {
      const tx = await this._tx(s, 'readwrite');
      tx.objectStore(s).clear();
      await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    }
  }
};

function fmtSize(b) {
  if (!b) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return `${b.toFixed(b >= 10 || i === 0 ? 0 : 1)} ${u[i]}`;
}

// Ambil gambar chapter dari IndexedDB → object URLs (null jika tidak lengkap)
async function getOfflineImages(chSlug) {
  try {
    const meta = await DL.getMeta(chSlug);
    if (!meta) return null;
    const pages = await DL.getPages(chSlug, meta.pageCount);
    if (pages.length !== meta.pageCount || pages.some(p => !p?.blob)) return null;
    return pages.map(p => URL.createObjectURL(p.blob));
  } catch { return null; }
}

const _dlBusy = new Set();

async function downloadChapter(manga, ch, btn) {
  if (!manga || !ch?.slug) return;
  if (_dlBusy.has(ch.slug)) return;
  if (await DL.isDownloaded(ch.slug)) { showToast('Chapter ini sudah tersimpan offline', 2000); return; }
  _dlBusy.add(ch.slug);
  const setBtn = (html, cls) => { if (btn) { btn.innerHTML = html; btn.className = 'ch-dl-btn ' + (cls || ''); } };
  try {
    setBtn(ic('loader', 'spin') + ' 0%', 'busy');
    const d = await api(`${PROXY}/api/chapter?slug=${encodeURIComponent(ch.slug)}`, 60000);
    const imgs = d?.images || [];
    if (!imgs.length) throw new Error('gambar tidak ditemukan');
    const blobs = [];
    let done = 0, size = 0;
    const fetchOne = async (src) => {
      const ep = _saver ? 'img-low' : 'img';
      const r = await fetch(`${PROXY}/api/${ep}?url=${encodeURIComponent(src)}`, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await r.blob();
      size += b.size; done++;
      setBtn(`${ic('loader', 'spin')} ${Math.round(done / imgs.length * 100)}%`, 'busy');
      return b;
    };
    for (let i = 0; i < imgs.length; i += 3) {
      blobs.push(...await Promise.all(imgs.slice(i, i + 3).map(fetchOne)));
    }
    await DL.saveChapter({
      chapterSlug: ch.slug,
      mangaSlug: manga.slug, mangaTitle: manga.title, mangaImg: manga.img,
      chapterTitle: ch.title || 'Chapter',
      pageCount: blobs.length, size,
      downloadedAt: Date.now()
    }, blobs);
    setBtn(ic('check'), 'done');
    showToast(`${ch.title || 'Chapter'} tersimpan — bisa dibaca offline`, 2500);
    updateOffCount();
  } catch (e) {
    console.warn('download err:', e.message);
    setBtn(ic('download'), '');
    showToast('Download gagal: ' + e.message, 3000);
  } finally {
    _dlBusy.delete(ch.slug);
  }
}

// Intercept klik tombol download (capture phase, sebelum handler ch-item)
document.addEventListener('click', async e => {
  const btn = e.target.closest('[data-dl]');
  if (!btn) return;
  e.stopPropagation();
  e.preventDefault();
  const item = btn.closest('.ch-item');
  const chSlug = btn.dataset.dl;
  const chTitle = item?.querySelector('.ch-num')?.textContent?.trim() || 'Chapter';
  // manga info dari context halaman detail
  const manga = { slug: _curMangaSlug, title: _curTitle, img: _curImg };
  // tandai tombol sudah-didownload saat render berikutnya
  downloadChapter(manga, { slug: chSlug, title: chTitle }, btn);
}, true);

// Tandai tombol download→check untuk chapter yang sudah didownload (dipanggil setelah chapter list dirender)
async function markDownloadedButtons() {
  const btns = document.querySelectorAll('[data-dl]');
  if (!btns.length) return;
  for (const b of btns) {
    if (b.classList.contains('done') || _dlBusy.has(b.dataset.dl)) continue;
    if (await DL.isDownloaded(b.dataset.dl)) { b.innerHTML = ic('check'); b.classList.add('done'); }
  }
}

/* ─── Panel Offline di Library ─── */
async function updateOffCount() {
  const el = $('lib-off-count');
  if (!el) return;
  const n = (await DL.list()).length;
  el.textContent = n ? `(${n})` : '';
}

async function renderOffline() {
  const list = $('offline-list');
  if (!list) return;
  const metas = (await DL.list()).sort((a, b) => b.downloadedAt - a.downloadedAt);
  if (!metas.length) {
    list.innerHTML = `<div class="empty-box" style="padding:3rem 1rem"><div class="ei">${ic('download')}</div><div class="et">Belum ada download</div><div class="es">Buka komik → daftar chapter → tekan ikon unduh untuk simpan dan baca offline.</div></div>`;
  } else {
    list.innerHTML = metas.map(m => `
      <div class="off-item" data-ch="${esc(m.chapterSlug)}" data-title="${esc(m.mangaTitle)}">
        <img src="${esc(m.mangaImg || '')}" loading="lazy" onerror="this.style.display='none'">
        <div class="oi-body">
          <div class="oi-title">${esc(m.mangaTitle)}</div>
          <div class="oi-sub">${esc(m.chapterTitle)} • ${m.pageCount} hlm • ${fmtSize(m.size)}</div>
        </div>
        <button class="off-del" data-del="${esc(m.chapterSlug)}" title="Hapus download">${ic('trash')}</button>
      </div>`).join('');
  }
  const size = metas.reduce((a, m) => a + (m.size || 0), 0);
  $('off-size').innerHTML = ic('package') + ` ${metas.length} chapter • ${fmtSize(size)} tersimpan di perangkat ini`;
}

$$('#lib-tabs .lib-tab').forEach(t => t.addEventListener('click', () => {
  $$('#lib-tabs .lib-tab').forEach(x => x.classList.remove('active'));
  t.classList.add('active');
  const tab = t.dataset.ltab;
  $('library-grid').classList.toggle('hidden', tab !== 'fav');
  $('lib-filters')?.classList.toggle('hidden', tab !== 'fav');
  $('history-panel')?.classList.toggle('hidden', tab !== 'hist');
  $('offline-panel').classList.toggle('hidden', tab !== 'offline');
  if (tab === 'offline') renderOffline();
  if (tab === 'hist') renderLibHistory();
}));

$('lib-ftype')?.addEventListener('change', e => { libFType = e.target.value; renderLibrary(); });
$('lib-fsort')?.addEventListener('change', e => { libFSort = e.target.value; renderLibrary(); });

$('offline-list')?.addEventListener('click', async e => {
  const del = e.target.closest('[data-del]');
  if (del) {
    e.stopPropagation();
    if (!confirm('Hapus chapter ini dari penyimpanan offline?')) return;
    await DL.remove(del.dataset.del);
    renderOffline(); updateOffCount();
    showToast('Download dihapus', 2000);
    return;
  }
  const item = e.target.closest('.off-item');
  if (item?.dataset.ch) openReader(item.dataset.ch, item.dataset.title || '');
});

$('off-clear-all')?.addEventListener('click', async () => {
  if (!confirm('Hapus SEMUA chapter yang didownload?')) return;
  await DL.clear();
  renderOffline(); updateOffCount();
  showToast('Semua download dihapus', 2000);
});

/* ─────────────────────────────────────────────────────
   NOTIFIKASI UPDATE BOOKMARK
   Cek chapter terbaru tiap komik di library; tampilkan bel notif
   jika ada chapter baru sejak terakhir dilihat.
───────────────────────────────────────────────────── */
const getBmsGlobal = () => { try { return JSON.parse(localStorage.getItem('kz_bookmarks')) || []; } catch { return []; } };
const getNotifSeen = () => { try { return JSON.parse(localStorage.getItem('kz_notif_seen')) || {}; } catch { return {}; } };
const setNotifSeen = (o) => { try { localStorage.setItem('kz_notif_seen', JSON.stringify(o)); } catch {} };
const getNotifMuted = () => { try { return JSON.parse(localStorage.getItem('kz_notif_mute')) || []; } catch { return []; } };
const setNotifMuted = (a) => { try { localStorage.setItem('kz_notif_mute', JSON.stringify(a)); } catch {} };

let notifUpdates = [];

function renderNotifBadge() {
  const badge = $('notif-badge');
  if (!badge) return;
  const n = notifUpdates.length;
  badge.hidden = n === 0;
  badge.textContent = n > 99 ? '99+' : n;
}

function renderNotifList() {
  const list = $('notif-list');
  if (!list) return;
  if (!notifUpdates.length) {
    const bms = getBmsGlobal();
    list.innerHTML = `<div class="notif-empty">${bms.length ? ic('sparkles') + ' Semua update sudah dibaca!' : ic('bookmark') + ' Bookmark komik favoritmu,<br>notifikasi update akan muncul di sini.'}</div>`;
    return;
  }
  list.innerHTML = notifUpdates.map(u => `
    <div class="notif-item" data-slug="${esc(u.slug)}">
      <img src="${esc(u.img)}" alt="" loading="lazy" onerror="this.style.display='none'">
      <div class="ni-body">
        <div class="ni-title">${esc(u.title)}</div>
        <div class="ni-ch">${ic('book')} ${esc(u.chTitle)} baru!</div>
        <div class="ni-time">${esc(u.date || '')}</div>
      </div>
    </div>`).join('');
}

async function checkNotif() {
  const bms = getBmsGlobal();
  if (!bms.length) { notifUpdates = []; renderNotifBadge(); renderNotifList(); return; }
  const seen = getNotifSeen();
  const muted = getNotifMuted();
  const firstRun = !localStorage.getItem('kz_notif_init');
  const newSeen = { ...seen };
  let seenChanged = false;
  try {
    const slugs = bms.map(b => b.slug).join(',');
    const r = await fetch(`${PROXY}/api/notif-check?slugs=${encodeURIComponent(slugs)}&_t=${Date.now()}`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) return;
    const d = await r.json();
    const updates = [];
    for (const item of (d.items || [])) {
      if (!item.chSlug) continue;
      const bm = bms.find(b => b.slug === item.slug);
      if (!bm) continue;
      if (firstRun || seen[item.slug] === undefined) {
        // inisialisasi / bookmark baru: anggap sudah dilihat, jangan notif
        if (newSeen[item.slug] !== item.chSlug) { newSeen[item.slug] = item.chSlug; seenChanged = true; }
      } else if (seen[item.slug] !== item.chSlug) {
        if (muted.includes(item.slug)) {
          // seri dibisukan dari halaman detailnya: catat sebagai sudah
          // dilihat agar tidak menumpuk, tapi jangan tampilkan notif
          if (newSeen[item.slug] !== item.chSlug) { newSeen[item.slug] = item.chSlug; seenChanged = true; }
        } else {
          updates.push({ slug: item.slug, title: bm.title, img: bm.img, chTitle: item.chTitle, chSlug: item.chSlug, date: item.date });
        }
      }
    }
    if (firstRun) { try { localStorage.setItem('kz_notif_init', '1'); } catch {} seenChanged = true; }
    if (seenChanged) setNotifSeen(newSeen);
    notifUpdates = updates;
  } catch (e) {
    console.warn('checkNotif err:', e.message);
  }
  renderNotifBadge();
  renderNotifList();
}

document.addEventListener('click', e => {
  const item = e.target.closest('.notif-item');
  if (item) {
    const slug = item.dataset.slug;
    const u = notifUpdates.find(x => x.slug === slug);
    if (u) {
      const seen = getNotifSeen();
      seen[slug] = u.chSlug;
      setNotifSeen(seen);
    }
    notifUpdates = notifUpdates.filter(x => x.slug !== slug);
    renderNotifBadge(); renderNotifList();
    $('notif-drop')?.classList.remove('open');
    openDetail(slug);
    return;
  }
  if (e.target.closest('#notif-bell')) {
    $('notif-drop')?.classList.toggle('open');
  } else if (!e.target.closest('#notif-wrap')) {
    $('notif-drop')?.classList.remove('open');
  }
});

$('notif-clear')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const seen = getNotifSeen();
  notifUpdates.forEach(u => { seen[u.slug] = u.chSlug; });
  setNotifSeen(seen);
  notifUpdates = [];
  renderNotifBadge(); renderNotifList();
});

// cek saat load + tiap 5 menit + saat tab kembali aktif
setInterval(checkNotif, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNotif(); });

/* ─────────────────────────────────────────────────────
   INIT
───────────────────────────────────────────────────── */
(async () => {
  initPopup();
  // Restore halaman dari URL (direct load / back dari Google / share link)
  routeFromPath();
  try {
    await loadHome();
  } catch (err) {
    console.error('Init error:', err);
    showToast('Gagal memuat data. Coba refresh halaman.');
  }
  // cek notifikasi update bookmark (tidak blocking)
  checkNotif();
})();

/* =====================================================
   PWA & INSTALL PROMPT LOGIC
   ===================================================== */

let deferredPrompt;
const pwaPrompt = document.getElementById('pwa-prompt');
const btnInstall = document.getElementById('pwa-install');
const btnCancel = document.getElementById('pwa-cancel');

// Detect iOS Safari
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches
  || ('standalone' in navigator && navigator.standalone);

// ── Android / Desktop Chrome ─────────────────────────────────
// beforeinstallprompt fires when Chrome deems the app installable.
// We prevent the default mini-infobar and show our own banner instead.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;

  // Only show if not already installed and not dismissed
  if (pwaPrompt && !isStandalone() && !sessionStorage.getItem('kz_pwa_dismissed')) {
    setTimeout(() => pwaPrompt.classList.add('show'), 1500);
  }
});

// ── iOS fallback (Safari doesn't fire beforeinstallprompt) ────
if (isIos() && !isStandalone()) {
  if (pwaPrompt && !sessionStorage.getItem('kz_pwa_dismissed')) {
    setTimeout(() => pwaPrompt.classList.add('show'), 1500);
  }
}

if (btnInstall) {
  btnInstall.addEventListener('click', async () => {
    if (isIos()) {
      // Show iOS instruction
      const textDiv = pwaPrompt.querySelector('.pwa-text');
      if (textDiv) {
        textDiv.innerHTML = '<h4>Cara Install di iOS</h4><p>Tekan <b>Share</b> ' + ic('upload') + ' lalu pilih <b>"Add to Home Screen"</b> ' + ic('plus') + '</p>';
      }
      btnInstall.style.display = 'none';
      btnCancel.textContent = 'Tutup';
      return;
    }

    // Android / Desktop: trigger native Chrome install dialog
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (outcome === 'accepted') {
      pwaPrompt.classList.remove('show');
    }
  });
}

if (btnCancel) {
  btnCancel.addEventListener('click', () => {
    pwaPrompt.classList.remove('show');
    sessionStorage.setItem('kz_pwa_dismissed', '1');
  });
}

// Hide prompt if app is already installed
window.addEventListener('appinstalled', () => {
  if (pwaPrompt) pwaPrompt.classList.remove('show');
  deferredPrompt = null;
});

/* ─────────────────────────────────────────────────────
   ONLINE USER COUNTER — SSE realtime
───────────────────────────────────────────────────── */
(function initOnlineCounter() {
  const navCount = document.getElementById('online-count');
  const footerCount = document.getElementById('footer-online-count');
  const mmenuCount = document.getElementById('mmenu-online-count');

  let _currentCount = null;
  let _animFrame = null;

  function updateText(n) {
    const text = n.toLocaleString('id-ID');
    if (navCount) navCount.textContent = text;
    if (footerCount) footerCount.textContent = text;
    if (mmenuCount) mmenuCount.textContent = text;
  }

  function animateCount(target) {
    if (typeof target !== 'number' || isNaN(target)) return;
    if (_currentCount === null) {
      _currentCount = target;
      updateText(target);
      return;
    }
    const start = _currentCount;
    const diff = target - start;
    if (diff === 0) return;

    if (_animFrame) cancelAnimationFrame(_animFrame);

    const duration = 600;
    const startTime = performance.now();

    function step(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutCubic
      const ease = 1 - Math.pow(1 - progress, 3);
      const val = Math.round(start + diff * ease);
      updateText(val);

      if (progress < 1) {
        _animFrame = requestAnimationFrame(step);
      } else {
        _currentCount = target;
        updateText(target);
        _animFrame = null;
      }
    }

    _animFrame = requestAnimationFrame(step);
  }

  let retryDelay = 1000;
  let esInstance = null;

  function sendHeartbeat() {
    fetch(`${PROXY}/api/online/ping`)
      .then(r => r.json())
      .then(d => {
        if (typeof d?.count === 'number') animateCount(d.count);
      })
      .catch(() => {});
  }

  function connectSSE() {
    if (esInstance) {
      try { esInstance.close(); } catch (e) {}
    }

    const url = `${PROXY}/api/online/stream`;
    esInstance = new EventSource(url);

    esInstance.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (typeof data.count === 'number') {
          animateCount(data.count);
          retryDelay = 1000;
        }
      } catch (err) {
        // ignore
      }
    };

    esInstance.onerror = () => {
      try { esInstance.close(); } catch (e) {}
      esInstance = null;
      setTimeout(connectSSE, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 30000);
    };
  }

  function pollFallback() {
    sendHeartbeat();
    setInterval(sendHeartbeat, 25000);
  }

  // Heartbeat ping every 45s to maintain active status
  sendHeartbeat();
  setInterval(sendHeartbeat, 45000);

  if (typeof EventSource !== 'undefined') {
    connectSSE();
  } else {
    pollFallback();
  }

  // When tab becomes active again, immediately refresh count
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      sendHeartbeat();
    }
  });
})();

/* =====================================================
   Security & Anti-Cloning
   ===================================================== */
(function initSecurity() {
  // Disable Right-Click Context Menu
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  // Prevent Image drag-and-drop
  document.addEventListener('dragstart', (e) => {
    if (e.target.nodeName === 'IMG' || e.target.nodeName === 'A') {
      e.preventDefault();
    }
  });

  // Disable DevTools Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    // F12
    if (e.key === 'F12') {
      e.preventDefault();
    }
    
    // Ctrl+Shift+I / Cmd+Option+I (Inspect)
    // Ctrl+Shift+J / Cmd+Option+J (Console)
    // Ctrl+Shift+C / Cmd+Option+C (Element select)
    // Ctrl+U / Cmd+U (View source)
    if (e.ctrlKey || e.metaKey) {
      if (e.shiftKey && ['I', 'J', 'C', 'i', 'j', 'c'].includes(e.key)) {
        e.preventDefault();
      }
      if (['U', 'u', 'S', 's'].includes(e.key)) {
        e.preventDefault();
      }
    }
  });
})();

/* ─────────────────────────────────────────────────────
   AKUN GOOGLE + SINKRONISASI LIBRARY & RIWAYAT (27 Nov 2026)
   Bookmark/riwayat selama ini hanya di localStorage HP. Bila pembaca
   login "Masuk dengan Google", datanya disinkronkan ke server
   (POST /api/auth/google, GET/PUT /api/sync) supaya aman walau ganti HP.
   Tamu tetap lokal seperti biasa. Token sesi disimpan di kz_auth.
───────────────────────────────────────────────────── */
(function () {
  const SYNC_KEYS = ['kz_bookmarks', 'kz_history', 'kz_read_stats', 'kz_ch_read', 'kz_notif_seen', 'kz_notif_mute', 'kz_avatar', 'kz_badge_pick'];
  const rawSet = localStorage.setItem.bind(localStorage);
  const rawRemove = localStorage.removeItem.bind(localStorage);
  const rawGet = localStorage.getItem.bind(localStorage);
  const parse = (k, dflt) => { try { const v = JSON.parse(rawGet(k)); return v == null ? dflt : v; } catch { return dflt; } };

  let auth = null;
  try { auth = JSON.parse(rawGet('kz_auth')); } catch { auth = null; }

  /* Jembatan login antar-domain: origin www.komikzone.web.id belum
     diizinkan di Google Cloud Console untuk client ID ini, jadi tombol
     di domain utama mengantar ke komik-zone.vercel.app (origin yang
     sudah diizinkan); sesudah login, sesi dikembalikan lewat fragment
     #kztoken= dan langsung dibersihkan dari URL. */
  const KZ_RETURN_HOSTS = ['www.komikzone.web.id', 'komikzone.web.id'];
  try {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    const ret = hash.get('kzlogin');
    if (ret && KZ_RETURN_HOSTS.includes(new URL(ret).hostname)) {
      sessionStorage.setItem('kz_login_return', ret);
      history.replaceState(null, '', location.pathname + location.search);
    }
    const packed = hash.get('kztoken');
    if (packed && KZ_RETURN_HOSTS.includes(location.hostname)) {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(packed.replace(/-/g, '+').replace(/_/g, '/')))));
      if (parsed && parsed.token && parsed.user) {
        auth = parsed;
        rawSet('kz_auth', JSON.stringify(auth));
      }
      history.replaceState(null, '', location.pathname + location.search);
    }
  } catch { }
  let syncTimer = null;
  let syncStatus = '';

  const apiBase = () => (typeof PROXY !== 'undefined' ? PROXY : '');

  /* Domain utama (www.komikzone.web.id) dilayani proyek Vercel tanpa env
     auth (GOOGLE_CLIENT_ID/SESSION_SECRET/DATABASE_URL kosong) sehingga
     /api/auth/config di sana enabled:false dan tombol login hilang.
     Env lengkap ada di proyek komik-zone.vercel.app, jadi auth+sync
     diarahkan ke sana bila same-origin tidak aktif (CORS server terbuka). */
  const AUTH_FALLBACK = 'https://komik-zone.vercel.app';
  let authBasePromise = null;
  function resolveAuth() {
    if (!authBasePromise) {
      authBasePromise = (async () => {
        try {
          const j = await (await fetch(`${apiBase()}/api/auth/config`)).json();
          if (j && j.enabled && j.clientId) return { base: apiBase(), cfg: j };
        } catch { }
        try {
          const j = await (await fetch(`${AUTH_FALLBACK}/api/auth/config`)).json();
          if (j && j.enabled && j.clientId) return { base: AUTH_FALLBACK, cfg: j };
        } catch { }
        return { base: apiBase(), cfg: { enabled: false } };
      })();
    }
    return authBasePromise;
  }

  function collectLocal() {
    return {
      bookmarks: parse('kz_bookmarks', []),
      history: parse('kz_history', []),
      readStats: parse('kz_read_stats', {}),
      chRead: parseInt(rawGet('kz_ch_read') || '0') || 0,
      notifSeen: parse('kz_notif_seen', {}),
      notifMute: parse('kz_notif_mute', []),
      avatar: parse('kz_avatar', null),
    };
  }

  function applyData(d) {
    if (!d) return;
    rawSet('kz_bookmarks', JSON.stringify(d.bookmarks || []));
    rawSet('kz_history', JSON.stringify(d.history || []));
    rawSet('kz_read_stats', JSON.stringify(d.readStats || {}));
    rawSet('kz_ch_read', String(d.chRead || 0));
    rawSet('kz_notif_seen', JSON.stringify(d.notifSeen || {}));
    rawSet('kz_notif_mute', JSON.stringify(d.notifMute || []));
    if (d.avatar) rawSet('kz_avatar', JSON.stringify(d.avatar));
    try { if (typeof renderLibrary === 'function') renderLibrary(); } catch { }
    try { if (typeof renderHistory === 'function') renderHistory(); } catch { }
  }

  function mergeData(local, remote) {
    if (!remote) return local;
    const bm = new Map();
    for (const b of (remote.bookmarks || [])) if (b && b.slug) bm.set(b.slug, b);
    for (const b of (local.bookmarks || [])) if (b && b.slug) bm.set(b.slug, b);
    const hs = new Map();
    for (const h of (remote.history || [])) if (h && h.mangaSlug) hs.set(h.mangaSlug, h);
    for (const h of (local.history || [])) {
      if (!h || !h.mangaSlug) continue;
      const old = hs.get(h.mangaSlug);
      if (!old || (h.time || 0) >= (old.time || 0)) hs.set(h.mangaSlug, h);
    }
    const history = [...hs.values()].sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, 15);
    const readStats = { ...(remote.readStats || {}) };
    for (const [k, v] of Object.entries(local.readStats || {})) readStats[k] = Math.max(readStats[k] || 0, v || 0);
    const notifSeen = { ...(remote.notifSeen || {}), ...(local.notifSeen || {}) };
    const notifMute = [...new Set([...(remote.notifMute || []), ...(local.notifMute || [])])];
    return {
      bookmarks: [...bm.values()],
      history,
      readStats,
      chRead: Math.max(local.chRead || 0, remote.chRead || 0),
      notifSeen,
      notifMute,
      avatar: local.avatar || remote.avatar || null,
    };
  }

  async function pushSync() {
    if (!auth || !auth.token) return;
    try {
      const r = await fetch(`${(await resolveAuth()).base}/api/sync`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + auth.token },
        body: JSON.stringify({ data: collectLocal() }),
      });
      if (r.status === 401) { doLogout(true); return; }
      if (r.ok) { syncStatus = 'Tersinkron ✓'; renderAccount(); }
    } catch { /* offline: sinkron lagi di perubahan berikutnya / login berikutnya */ }
  }

  function scheduleSync() {
    if (!auth) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(pushSync, 1200);
  }

  localStorage.setItem = function (k, v) {
    rawSet(k, v);
    if (SYNC_KEYS.includes(k)) scheduleSync();
  };
  localStorage.removeItem = function (k) {
    rawRemove(k);
    if (SYNC_KEYS.includes(k)) scheduleSync();
  };

  async function pullMergePush() {
    if (!auth || !auth.token) return;
    try {
      const r = await fetch(`${(await resolveAuth()).base}/api/sync`, { headers: { 'Authorization': 'Bearer ' + auth.token } });
      if (r.status === 401) { doLogout(true); return; }
      if (r.ok) {
        const j = await r.json();
        if (j.profile && auth) {
          auth.user = { ...(auth.user || {}), name: j.profile.name || (auth.user || {}).name, email: j.profile.email || (auth.user || {}).email, picture: j.profile.picture || (auth.user || {}).picture, createdAt: j.profile.createdAt || (auth.user || {}).createdAt };
          rawSet('kz_auth', JSON.stringify(auth));
        }
        const merged = mergeData(collectLocal(), j.data);
        applyData(merged);
        await pushSync();
        syncStatus = 'Tersinkron ✓';
        renderAccount();
      }
    } catch { }
  }

  async function handleGoogleCredential(idToken) {
    try {
      const r = await fetch(`${(await resolveAuth()).base}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: idToken }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.token) { showToast('Login Google gagal, coba lagi ya', 2600); return; }
      auth = { token: j.token, user: j.user };
      rawSet('kz_auth', JSON.stringify(auth));
      try {
        const ret = sessionStorage.getItem('kz_login_return');
        if (ret && KZ_RETURN_HOSTS.includes(new URL(ret).hostname) && new URL(ret).hostname !== location.hostname) {
          sessionStorage.removeItem('kz_login_return');
          const packed = btoa(unescape(encodeURIComponent(JSON.stringify(auth)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
          location.href = ret.replace(/\/$/, '') + '/profil#kztoken=' + packed;
          return;
        }
      } catch { }
      renderAccount();
      showToast('Login berhasil — Library & riwayatmu sekarang tersinkron', 2800);
      await pullMergePush();
    } catch {
      showToast('Login Google gagal, periksa koneksi', 2600);
    }
  }
  // Dipakai GIS (web) dan jembatan native aplikasi Android (v1.4+).
  window.__kzHandleGoogleCredential = handleGoogleCredential;

  function doLogout(silent) {
    auth = null;
    rawRemove('kz_auth');
    renderAccount();
    renderProfile();
    if (!silent) showToast('Kamu sudah keluar. Data di HP ini tetap ada.', 2400);
  }

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function renderAccount() {
    const box = document.getElementById('kz-account');
    if (!box) return;
    if (auth && auth.user) {
      const u = auth.user;
      box.innerHTML = `<div class="kz-acc-card">
        ${avatarHtml(46)}
        <div class="kz-acc-info">
          <div class="kz-acc-name">${esc(u.name || 'Pembaca')}</div>
          <div class="kz-acc-mail">${esc(u.email || '')}</div>
          <div class="kz-acc-sync">${esc(syncStatus || 'Library & riwayat tersinkron ke akun Google')}</div>
        </div>
        <button class="kz-acc-btn ghost" id="kz-logout">Keluar</button>
      </div>`;
      const btn = document.getElementById('kz-logout');
      if (btn) btn.onclick = () => doLogout(false);
    } else {
      box.innerHTML = `<div class="kz-acc-card">
        <div class="kz-acc-note"><strong>Masuk / Daftar dengan Google</strong> biar Library & riwayat bacamu tersimpan di akun — ganti HP pun tetap aman. Belum punya akun? Masuk pertama kali otomatis mendaftarkan akunmu.</div>
        <span id="kz-google-btn"></span>
      </div>`;
      initGoogleButton(document.getElementById('kz-google-btn'));
    }
    renderProfile();
  }

  let gisReadyPromise = null;
  let cfgPromise = null;
  function getAuthConfig() {
    if (!cfgPromise) cfgPromise = resolveAuth().then(a => a.cfg);
    return cfgPromise;
  }
  function ensureGis(clientId) {
    if (!gisReadyPromise) {
      gisReadyPromise = (async () => {
        await new Promise((resolve, reject) => {
          if (window.google && google.accounts && google.accounts.id) return resolve();
          const sc = document.createElement('script');
          sc.src = 'https://accounts.google.com/gsi/client';
          sc.async = true; sc.defer = true;
          sc.onload = resolve; sc.onerror = reject;
          document.head.appendChild(sc);
        });
        google.accounts.id.initialize({
          client_id: clientId,
          callback: (resp) => { if (resp && resp.credential) handleGoogleCredential(resp.credential); },
        });
      })();
      gisReadyPromise.catch(() => { gisReadyPromise = null; });
    }
    return gisReadyPromise;
  }
  async function initGoogleButton(holder) {
    if (!holder) return;
    const inApp = /KomikZoneAndroid/.test(navigator.userAgent);
    if (inApp) {
      const btn = document.createElement('button');
      btn.className = 'kz-acc-btn';
      btn.textContent = 'Masuk dengan Google';
      if (window.KomikZoneNative && typeof window.KomikZoneNative.loginGoogle === 'function') {
        btn.onclick = () => window.KomikZoneNative.loginGoogle();
      } else {
        btn.onclick = () => showToast('Login dari aplikasi aktif mulai versi berikutnya. Sementara, login lewat browser di komik-zone.vercel.app ya', 3400);
      }
      holder.innerHTML = '';
      holder.appendChild(btn);
      return;
    }
    try {
      const resolved = await resolveAuth();
      const cfg = resolved.cfg;
      if (!cfg.enabled || !cfg.clientId) { const card = holder.closest('.kz-acc-card, .pf-guest-card'); if (card) card.style.display = 'none'; return; }
      if (resolved.base === AUTH_FALLBACK && KZ_RETURN_HOSTS.includes(location.hostname)) {
        const btn = document.createElement('button');
        btn.className = 'kz-acc-btn';
        btn.textContent = 'Masuk / Daftar dengan Google';
        btn.onclick = () => { location.href = AUTH_FALLBACK + '/profil#kzlogin=' + encodeURIComponent(location.origin); };
        holder.innerHTML = '';
        holder.appendChild(btn);
        return;
      }
      await ensureGis(cfg.clientId);
      holder.innerHTML = '';
      google.accounts.id.renderButton(holder, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with' });
    } catch {
      holder.innerHTML = '';
      const btn = document.createElement('button');
      btn.className = 'kz-acc-btn';
      btn.textContent = 'Masuk dengan Google';
      btn.onclick = () => initGoogleButton(holder);
      holder.appendChild(btn);
    }
  }

  /* ─── PROFIL & PENGATURAN ─── */
  const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const ico = (p) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const P_USER = '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>';
  const P_GEAR = '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3"/><path d="M14 2v4M8 10v4M16 18v4"/>';
  const P_PEN = '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>';
  const P_CHEV = '<path d="m9 18 6-6-6-6"/>';
  const P_SPARK = '<path d="M12 2l2.5 6.9L21.5 11l-7 2.1L12 20l-2.5-6.9L2.5 11l7-2.1z"/>';
  const FRAMES = [
    { id: 'emas', name: 'Emas', css: 'linear-gradient(135deg,#ffe9a8,#ffb400 45%,#b97e00)' },
    { id: 'none', name: 'Tanpa bingkai', css: 'transparent' },
    { id: 'perak', name: 'Perak', css: 'linear-gradient(135deg,#ffffff,#aeb6c2 50%,#6e7683)' },
    { id: 'api', name: 'Api', css: 'linear-gradient(135deg,#ffd29b,#ff7847 50%,#c81e1e)' },
    { id: 'langit', name: 'Langit', css: 'linear-gradient(135deg,#bfe3ff,#38bdf8 50%,#1d4ed8)' },
    { id: 'ungu', name: 'Ungu', css: 'linear-gradient(135deg,#ecd9ff,#a855f7 50%,#6d28d9)' },
  ];
  const PRESET_HUES = [45, 200, 265, 340, 150, 15, 95, 220];

  function getAvatarPref() {
    const p = parse('kz_avatar', null);
    return { t: (p && p.t) || 'google', hue: (p && p.hue) || 45, f: (p && p.f) || 'emas', src: (p && p.src) || '' };
  }
  function frameCss(id) { const fr = FRAMES.find(x => x.id === id); return fr ? fr.css : 'transparent'; }
  function avatarHtml(size, pref, user) {
    const pr = pref || getAvatarPref();
    const u = user || (auth && auth.user) || {};
    const initial = esc(String(u.name || 'K').trim().charAt(0).toUpperCase() || 'K');
    let inner;
    if (pr.t === 'img' && pr.src) inner = `<img src="${esc(pr.src)}" alt="">`;
    else if (pr.t === 'google' && u.picture) inner = `<img src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">`;
    else if (pr.t === 'preset') inner = `<span class="pf-ava-letter" style="background:linear-gradient(135deg,hsl(${pr.hue} 85% 62%),hsl(${(pr.hue + 40) % 360} 80% 42%))">${initial}</span>`;
    else if (u.picture) inner = `<img src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer">`;
    else inner = `<span class="pf-ava-letter" style="background:linear-gradient(135deg,#ffd97a,#ffb400)">${initial}</span>`;
    return `<span class="pf-ava f-${esc(pr.f)}" style="width:${size}px;height:${size}px;--pf-frame:${frameCss(pr.f)}">${inner}</span>`;
  }
  function fmtJoined(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return `Gabung ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
  }
  const MON_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function fmtJoinedFull(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return `Gabung ${d.getDate()} ${MON_SHORT[d.getMonth()]} ${d.getFullYear()}`;
  }
  function fmtAgo(ts) {
    const s = Math.max(1, Math.floor((Date.now() - (ts || 0)) / 1000));
    if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} menit lalu`;
    if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} hari lalu`;
    return `${Math.floor(s / (86400 * 30))} bulan lalu`;
  }
  function pfStats() {
    const bookmarks = parse('kz_bookmarks', []);
    const history = parse('kz_history', []);
    const stats = (typeof getReadStats === 'function') ? getReadStats() : {};
    const streak = (typeof calcStreak === 'function') ? calcStreak(stats) : 0;
    const chRead = parseInt(rawGet('kz_ch_read') || '0') || 0;
    return { bookmarks, history, streak, chRead };
  }
  const RANKS = [
    { r: 'E-Rank', min: 0 }, { r: 'D-Rank', min: 500 }, { r: 'C-Rank', min: 2000 },
    { r: 'B-Rank', min: 5000 }, { r: 'A-Rank', min: 12000 }, { r: 'S-Rank', min: 25000 },
    { r: 'National Level', min: 50000 },
  ];
  function auraInfo(st) {
    const pts = st.chRead * 10 + st.bookmarks.length * 5 + st.history.length * 2 + st.streak * 20;
    let idx = 0;
    for (let i = 0; i < RANKS.length; i++) if (pts >= RANKS[i].min) idx = i;
    const cur = RANKS[idx];
    const next = RANKS[idx + 1] || null;
    const pct = next ? Math.min(100, Math.round((pts - cur.min) / (next.min - cur.min) * 100)) : 100;
    return { pts, rank: cur.r, next, pct, left: next ? next.min - pts : 0 };
  }
  const TIER_COLORS = { Common: '#94a3b8', Rare: '#c4b5fd', Epic: '#fbbf24', Legendary: '#e8eaf0', Mythical: '#c4b5fd' };
  const TIER_BOX = { Common: ['#2f6bff', '#1d4ed8'], Rare: ['#8b5cf6', '#6d28d9'], Epic: ['#fbbf24', '#f59e0b'], Legendary: ['#ffffff', '#c9ccd6'], Mythical: ['#4c1d95', '#1e1033'] };
  const TIER_DARK_GLYPH = { Epic: true, Legendary: true };
  const typeShare = (ctx, type) => { const t = ctx.bookmarks.length; return t >= 5 && ctx.bookmarks.filter(b => (b.type || '') === type).length / t >= 0.6; };
  const IC_TARGET = '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>';
  const IC_BM = '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>';
  const IC_COMPASS = '<circle cx="12" cy="12" r="10"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36z"/>';
  const IC_BOOK = '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>';
  const IC_FLAME = '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>';
  const IC_SPARK2 = '<path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/>';
  const IC_ZAP = '<path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/>';
  const BADGES = [
    { id: 'hE', group: 'Hunter', name: 'Hunter E-Rank', desc: 'Kumpulkan 500 Aura', tier: 'Common', g: ['#fbbf24', '#d97706'], icon: IC_TARGET, test: c => c.pts >= 500 },
    { id: 'hD', group: 'Hunter', name: 'Hunter D-Rank', desc: 'Kumpulkan 2.000 Aura', tier: 'Rare', g: ['#fbbf24', '#d97706'], icon: IC_TARGET, test: c => c.pts >= 2000 },
    { id: 'hC', group: 'Hunter', name: 'Hunter C-Rank', desc: 'Kumpulkan 5.000 Aura', tier: 'Rare', g: ['#f59e0b', '#b45309'], icon: IC_TARGET, test: c => c.pts >= 5000 },
    { id: 'hB', group: 'Hunter', name: 'Hunter B-Rank', desc: 'Kumpulkan 12.000 Aura', tier: 'Epic', g: ['#f59e0b', '#b45309'], icon: IC_TARGET, test: c => c.pts >= 12000 },
    { id: 'hA', group: 'Hunter', name: 'Hunter A-Rank', desc: 'Kumpulkan 25.000 Aura', tier: 'Epic', g: ['#f97316', '#c2410c'], icon: IC_TARGET, test: c => c.pts >= 25000 },
    { id: 'hS', group: 'Hunter', name: 'Hunter S-Rank', desc: 'Kumpulkan 50.000 Aura', tier: 'Legendary', g: ['#f97316', '#c2410c'], icon: IC_TARGET, test: c => c.pts >= 50000 },
    { id: 'l5', group: 'Librarian', name: 'Librarian V', desc: 'Simpan 10 bookmark', tier: 'Common', g: ['#a78bfa', '#7c3aed'], icon: IC_BM, test: c => c.bookmarks.length >= 10 },
    { id: 'l4', group: 'Librarian', name: 'Librarian IV', desc: 'Simpan 50 bookmark', tier: 'Common', g: ['#a78bfa', '#7c3aed'], icon: IC_BM, test: c => c.bookmarks.length >= 50 },
    { id: 'l3', group: 'Librarian', name: 'Librarian III', desc: 'Simpan 150 bookmark', tier: 'Rare', g: ['#8b5cf6', '#6d28d9'], icon: IC_BM, test: c => c.bookmarks.length >= 150 },
    { id: 'l2', group: 'Librarian', name: 'Librarian II', desc: 'Simpan 500 bookmark', tier: 'Rare', g: ['#8b5cf6', '#6d28d9'], icon: IC_BM, test: c => c.bookmarks.length >= 500 },
    { id: 'l1', group: 'Librarian', name: 'Librarian I', desc: 'Simpan 1.000 bookmark', tier: 'Rare', g: ['#7c3aed', '#5b21b6'], icon: IC_BM, test: c => c.bookmarks.length >= 1000 },
    { id: 'aF', group: 'Adventurer', name: 'Adventurer F-Rank', desc: 'Baca 10 judul berbeda', tier: 'Common', g: ['#34d399', '#059669'], icon: IC_COMPASS, test: c => c.history.length >= 10 },
    { id: 'aC', group: 'Adventurer', name: 'Adventurer C-Rank', desc: 'Baca 50 judul berbeda', tier: 'Common', g: ['#34d399', '#059669'], icon: IC_COMPASS, test: c => c.history.length >= 50 },
    { id: 'aB', group: 'Adventurer', name: 'Adventurer B-Rank', desc: 'Baca 100 judul berbeda', tier: 'Rare', g: ['#10b981', '#047857'], icon: IC_COMPASS, test: c => c.history.length >= 100 },
    { id: 'aA', group: 'Adventurer', name: 'Adventurer A-Rank', desc: 'Baca 500 judul berbeda', tier: 'Rare', g: ['#10b981', '#047857'], icon: IC_COMPASS, test: c => c.history.length >= 500 },
    { id: 'aS', group: 'Adventurer', name: 'Adventurer S-Rank', desc: 'Baca 1.000 judul berbeda', tier: 'Epic', g: ['#0d9488', '#115e59'], icon: IC_COMPASS, test: c => c.history.length >= 1000 },
    { id: 'p100', group: 'Pembaca', name: 'Pemburu Chapter', desc: 'Baca 100 chapter', tier: 'Rare', g: ['#f472b6', '#db2777'], icon: IC_BOOK, test: c => c.chRead >= 100 },
    { id: 'p500', group: 'Pembaca', name: 'Hunter Legendaris', desc: 'Baca 500 chapter', tier: 'Epic', g: ['#fb7185', '#e11d48'], icon: IC_BOOK, test: c => c.chRead >= 500 },
    { id: 'aw', group: 'Pertama Kali', name: 'Awakened', desc: 'Baca chapter pertamamu', tier: 'Common', g: ['#38bdf8', '#2563eb'], icon: IC_SPARK2, test: c => c.chRead >= 1 },
    { id: 'ib', group: 'Pertama Kali', name: 'Ice Breaker', desc: 'Simpan bookmark pertamamu', tier: 'Common', g: ['#22d3ee', '#0891b2'], icon: IC_ZAP, test: c => c.bookmarks.length >= 1 },
    { id: 'aktif', group: 'Spesial', name: 'Pembaca Aktif', desc: 'Streak baca 3 hari', tier: 'Common', g: ['#fb923c', '#ea580c'], icon: IC_FLAME, test: c => c.streak >= 3 },
    { id: 'entW', group: 'Spesial', name: 'Manhwa Enthusiast', desc: '60% bookmarkmu Manhwa (min. 5)', tier: 'Common', g: ['#60a5fa', '#2563eb'], icon: IC_BM, test: c => typeShare(c, 'Manhwa') },
    { id: 'entM', group: 'Spesial', name: 'Manga Enthusiast', desc: '60% bookmarkmu Manga (min. 5)', tier: 'Common', g: ['#f87171', '#dc2626'], icon: IC_BM, test: c => typeShare(c, 'Manga') },
    { id: 'entH', group: 'Spesial', name: 'Manhua Enthusiast', desc: '60% bookmarkmu Manhua (min. 5)', tier: 'Common', g: ['#4ade80', '#16a34a'], icon: IC_BM, test: c => typeShare(c, 'Manhua') },
  ];
  const SPECIAL_BADGES = [
    { id: 'owner', name: 'Owner', desc: 'Pemilik KomikZone', g: ['#f59e0b', '#dc2626'], icon: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1 1 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>' },
    { id: 'king', name: 'King', desc: 'Raja KomikZone', g: ['#fbbf24', '#b45309'], icon: '<path d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.24a1 1 0 0 0 1.52.28l3.5-3.18a.5.5 0 0 1 .84.54l-1.83 9.55a2 2 0 0 1-1.97 1.63H6.55a2 2 0 0 1-1.97-1.63L2.75 6.15a.5.5 0 0 1 .84-.54l3.5 3.18a1 1 0 0 0 1.52-.28z"/><path d="M5 21h14"/>' },
  ];

  let pfTab = 'bookmark';
  function pfRow(img, title, sub, slug) {
    return `<button class="pf-row" data-pf-slug="${esc(slug || '')}">
      <span class="pf-row-img">${img ? `<img src="${esc(img)}" loading="lazy" alt="">` : ''}</span>
      <span class="pf-row-main"><span class="pf-row-title">${esc(title || '')}</span><span class="pf-row-sub">${esc(sub || '')}</span></span>
      ${ico(P_CHEV)}
    </button>`;
  }
  function pfListHtml(st) {
    if (pfTab === 'bookmark') {
      if (!st.bookmarks.length) return '<div class="pf-empty">Belum ada komik tersimpan. Simpan komik favoritmu dari halaman detailnya.</div>';
      return st.bookmarks.map(b => {
        const h = st.history.find(x => x.mangaSlug === b.slug);
        const chNum = h ? (parseInt(String(h.chapterTitle || '').replace(/[^0-9]/g, ''), 10) || 0) : 0;
        const total = b.totalCh || 0;
        const pct = total && chNum ? Math.min(100, Math.round(chNum / total * 100)) : 0;
        const sub = h ? `Ch. ${chNum} dari ${total || '?'}` : (total ? `${total} chapter • belum dibaca` : 'Belum dibaca');
        return `<button class="pf-row" data-pf-slug="${esc(b.slug || '')}">
          <span class="pf-row-img">${b.img ? `<img src="${esc(b.img)}" loading="lazy" alt="">` : ''}</span>
          <span class="pf-row-main"><span class="pf-row-title">${esc(b.title || '')}</span><span class="pf-row-sub">${esc(sub)}</span>${total ? `<span class="pf-row-prog"><i style="width:${pct}%"></i></span>` : ''}${h ? `<span class="pf-row-ago">Dibaca ${esc(fmtAgo(h.time))}</span>` : ''}</span>
        </button>`;
      }).join('');
    }
    if (!st.history.length) return '<div class="pf-empty">Belum ada riwayat baca. Mulai baca komik pertamamu yuk.</div>';
    return st.history.map(h => pfRow(h.img, h.title, `${h.chapterTitle || ''} • ${fmtAgo(h.time)}`, h.mangaSlug)).join('');
  }

  function renderProfile() {
    const root = document.getElementById('pf-root');
    if (!root) return;
    const st = pfStats();
    if (!auth || !auth.user) {
      root.innerHTML = `<div class="pf-guest-card">
        <div class="pf-guest-ava">${ico(P_USER)}</div>
        <div class="pf-guest-title">Halo, Pembaca!</div>
        <p class="pf-guest-sub">Masuk / Daftar dengan Google buat punya profil sendiri — Library, riwayat baca, Aura & lencanamu tersimpan di akun dan ikut ke semua perangkat. Belum punya akun? Masuk pertama kali otomatis mendaftarkan akunmu, tanpa formulir tambahan.</p>
        <span id="kz-google-btn-pf"></span>
        <button class="pf-btn ghost" id="pf-guest-settings">${ico(P_GEAR)} Pengaturan</button>
      </div>
      <div class="pf-stats">
        <div class="pf-stat"><div class="pf-stat-num">${st.history.length}</div><div class="pf-stat-lbl">Riwayat</div></div>
        <div class="pf-stat"><div class="pf-stat-num">${st.bookmarks.length}</div><div class="pf-stat-lbl">Bookmark</div></div>
        <div class="pf-stat"><div class="pf-stat-num">${st.chRead}</div><div class="pf-stat-lbl">Chapter</div></div>
        <div class="pf-stat"><div class="pf-stat-num">${st.streak}</div><div class="pf-stat-lbl">Streak</div></div>
      </div>`;
      initGoogleButton(document.getElementById('kz-google-btn-pf'));
      const gs = document.getElementById('pf-guest-settings');
      if (gs) gs.onclick = () => navigate('settings');
      return;
    }
    const u = auth.user;
    const isOwner = (u.email || '').toLowerCase() === 'dknimelol@gmail.com';
    const aura = isOwner ? { pts: 'MAX', rank: 'National Level', next: null, pct: 100, left: 0 } : auraInfo(st);
    const bctx = { ...st, pts: auraInfo(st).pts };
    const handle = '@' + String(u.email || 'pembaca').split('@')[0];
    root.innerHTML = `
    <div class="pf-banner"><button class="pf-banner-edit" id="pf-banner-edit" aria-label="Ubah avatar">${ico(P_PEN)}</button></div>
    <div class="pf-idrow">
      <div class="pf-ava-wrap">${avatarHtml(88)}<button class="pf-ava-edit" id="pf-ava-edit" aria-label="Ubah avatar">${ico(P_PEN)}</button></div>
      <div class="pf-id">
        <div class="pf-name">${esc(u.name || 'Pembaca')}${isOwner ? ' <span class="pf-chip owner">OWNER</span>' : ''}</div>
        <div class="pf-handle">${esc(handle)}</div>
        <div class="pf-joined">${esc(fmtJoinedFull(u.createdAt))}</div>
      </div>
    </div>
    <div class="pf-actions">
      <button class="pf-btn" id="pf-btn-avatar">${ico(P_USER)} Ubah avatar</button>
      <button class="pf-btn" id="pf-btn-settings">${ico(P_GEAR)} Pengaturan</button>
    </div>
    <div class="pf-stats">
      <div class="pf-stat"><div class="pf-stat-num gold">${st.history.length}</div><div class="pf-stat-lbl">Riwayat</div></div>
      <div class="pf-stat"><div class="pf-stat-num gold">${st.bookmarks.length}</div><div class="pf-stat-lbl">Bookmark</div></div>
      <div class="pf-stat"><div class="pf-stat-num gold">${st.chRead}</div><div class="pf-stat-lbl">Chapter</div></div>
      <div class="pf-stat"><div class="pf-stat-num gold">${st.streak}</div><div class="pf-stat-lbl">Streak</div></div>
    </div>
    <div class="pf-aura${aura.rank === 'National Level' ? ' max' : ''}" id="pf-aura-card" title="Lihat Aura & Lencana">
      <span class="pf-aura-star"><svg viewBox="0 0 24 24" fill="#FFB400" aria-hidden="true"><path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z"/></svg></span>
      <div class="pf-aura-main">
        <div class="pf-aura-top">
          <span class="pf-aura-pts"><strong>${aura.pts}</strong> Aura</span>
          <span class="pf-aura-rank">${esc(aura.rank === 'National Level' ? 'National Level' : 'Hunter ' + aura.rank)}</span>
        </div>
        <div class="pf-aura-bar"><div class="pf-aura-fill" style="width:${aura.pct}%"></div></div>
        <div class="pf-aura-sub"><span>${aura.next ? `${aura.left} aura lagi buat naik ke ${esc(aura.next.r === 'National Level' ? 'National Level' : 'Hunter ' + aura.next.r)}` : 'Kamu sudah di peringkat tertinggi. Luar biasa!'}</span><span class="pf-aura-chev">›</span></div>
      </div>
    </div>
    ${(() => { const byId = {}; ALL_BADGES().forEach(b => byId[b.id] = b); const list = shownBadgeIds(isOwner, bctx).map(id => byId[id]).filter(Boolean).map(b => { const sp = b.id === 'owner' || b.id === 'king'; return { ...b, tile: sp ? b.g : (TIER_BOX[b.tier] || b.g), dark: sp ? false : !!TIER_DARK_GLYPH[b.tier] }; }); if (!list.length) return ''; return `<div class="pf-sec-title">LENCANA</div><div class="pf-badges">${list.map(b => `<div class="pf-badge got t-${(b.tier || 'special').toLowerCase()}" title="${esc(b.desc)}"><span class="pf-badge-ic" style="background:linear-gradient(135deg,${b.tile[0]},${b.tile[1]})${b.dark ? ';color:#171205' : ''}">${badgeArt(b)}</span><span class="pf-badge-name">${esc(b.name)}</span></div>`).join('')}</div>`; })()}
    <div class="pf-tabs">
      <button class="pf-tab ${pfTab === 'bookmark' ? 'active' : ''}" data-pftab="bookmark">Bookmark</button>
      <button class="pf-tab ${pfTab === 'riwayat' ? 'active' : ''}" data-pftab="riwayat">Riwayat</button>
    </div>
    <div class="pf-list" id="pf-list">${pfListHtml(st)}</div>`;
    const openAv = () => openAvatarModal();
    document.getElementById('pf-ava-edit')?.addEventListener('click', openAv);
    document.getElementById('pf-banner-edit')?.addEventListener('click', openAv);
    document.getElementById('pf-btn-avatar')?.addEventListener('click', openAv);
    document.getElementById('pf-btn-settings')?.addEventListener('click', () => navigate('settings'));
    document.getElementById('pf-aura-card')?.addEventListener('click', () => navigate('aura'));
    root.querySelectorAll('[data-pftab]').forEach(b => b.addEventListener('click', () => { pfTab = b.dataset.pftab; renderProfile(); }));
    root.querySelectorAll('[data-pf-slug]').forEach(r => r.addEventListener('click', () => { const s = r.dataset.pfSlug; if (s && typeof openDetail === 'function') openDetail(s); }));
  }

  /* ─── Modal ubah avatar ─── */
  let avDraft = null;
  let avTab = 'foto';
  function openAvatarModal() {
    avDraft = getAvatarPref();
    avTab = 'foto';
    let ov = document.getElementById('pf-av-modal');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.className = 'pf-modal-ov';
    ov.id = 'pf-av-modal';
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    drawAvatarModal();
  }
  function closeAvatarModal() {
    document.getElementById('pf-av-modal')?.remove();
    document.body.style.overflow = '';
  }
  function drawAvatarModal() {
    const ov = document.getElementById('pf-av-modal');
    if (!ov || !avDraft) return;
    const u = (auth && auth.user) || {};
    const foto = avTab === 'foto' ? `
      <div class="pf-av-grid">
        <label class="pf-av-opt pf-av-upload"><input type="file" id="pf-av-file" accept="image/*" hidden><span class="pf-av-thumb up">${ico('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>')}</span><span>Unggah foto</span></label>
        ${avDraft.src ? `<button class="pf-av-opt ${avDraft.t === 'img' ? 'sel' : ''}" data-av="img"><span class="pf-av-thumb"><img src="${esc(avDraft.src)}" alt=""></span><span>Foto kamu</span></button>` : ''}
        ${u.picture ? `<button class="pf-av-opt ${avDraft.t === 'google' ? 'sel' : ''}" data-av="google"><span class="pf-av-thumb"><img src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer"></span><span>Foto Google</span></button>` : ''}
        ${PRESET_HUES.map(h => `<button class="pf-av-opt ${avDraft.t === 'preset' && avDraft.hue === h ? 'sel' : ''}" data-av="preset" data-hue="${h}"><span class="pf-av-thumb letter" style="background:linear-gradient(135deg,hsl(${h} 85% 62%),hsl(${(h + 40) % 360} 80% 42%))">${esc(String(u.name || 'K').charAt(0).toUpperCase())}</span><span>Preset ${h}</span></button>`).join('')}
      </div>` : `
      <div class="pf-av-grid">
        ${FRAMES.map(fr => `<button class="pf-av-opt ${avDraft.f === fr.id ? 'sel' : ''}" data-frame="${fr.id}"><span class="pf-ava f-${fr.id}" style="width:56px;height:56px;--pf-frame:${fr.css}"><span class="pf-ava-letter" style="background:linear-gradient(135deg,#3a3f4a,#23262e)">K</span></span><span>${esc(fr.name)}</span></button>`).join('')}
      </div>`;
    ov.innerHTML = `<div class="pf-modal">
      <div class="pf-modal-head"><div><div class="pf-modal-title">Ubah avatar</div><div class="pf-modal-sub">Pilih foto dan bingkai. Pratinjaunya langsung kelihatan.</div></div><button class="pf-modal-x" id="pf-av-x" aria-label="Tutup">✕</button></div>
      <div class="pf-modal-prev">${avatarHtml(84, avDraft)}<div class="pf-modal-prev-name">${esc(u.name || 'Pembaca')}</div></div>
      <div class="pf-av-tabs">
        <button class="pf-av-tab ${avTab === 'foto' ? 'active' : ''}" data-avtab="foto">Foto profil</button>
        <button class="pf-av-tab ${avTab === 'bingkai' ? 'active' : ''}" data-avtab="bingkai">Bingkai</button>
      </div>
      ${foto}
      <div class="pf-modal-foot">
        <button class="pf-btn ghost" id="pf-av-cancel">Batal</button>
        <button class="pf-btn gold" id="pf-av-save">Pakai</button>
      </div>
    </div>`;
    ov.onclick = (e) => { if (e.target === ov) closeAvatarModal(); };
    document.getElementById('pf-av-x').onclick = closeAvatarModal;
    document.getElementById('pf-av-cancel').onclick = closeAvatarModal;
    document.getElementById('pf-av-save').onclick = () => {
      try { localStorage.setItem('kz_avatar', JSON.stringify(avDraft)); } catch { }
      closeAvatarModal();
      renderAccount();
      showToast('Avatar diperbarui', 1800);
    };
    const fi = document.getElementById('pf-av-file');
    if (fi) fi.onchange = () => {
      const file = fi.files && fi.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type)) { showToast('Pilih file gambar dulu ya', 2000); return; }
      if (file.size > 5 * 1024 * 1024) { showToast('Foto maksimal 5 MB', 2000); return; }
      const rd = new FileReader();
      rd.onload = () => {
        const img = new Image();
        img.onload = () => {
          const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
          const cx2 = cv.getContext('2d');
          const s = Math.min(img.width, img.height);
          cx2.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
          avDraft.t = 'img'; avDraft.src = cv.toDataURL('image/jpeg', 0.85);
          drawAvatarModal();
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    };
    ov.querySelectorAll('[data-avtab]').forEach(b => b.onclick = () => { avTab = b.dataset.avtab; drawAvatarModal(); });
    ov.querySelectorAll('[data-av]').forEach(b => b.onclick = () => {
      avDraft.t = b.dataset.av;
      if (b.dataset.hue) avDraft.hue = parseInt(b.dataset.hue);
      drawAvatarModal();
    });
    ov.querySelectorAll('[data-frame]').forEach(b => b.onclick = () => { avDraft.f = b.dataset.frame; drawAvatarModal(); });
  }

  /* ─── Pengaturan ─── */
  function stRow(id, title, sub, bodyHtml, open) {
    return `<div class="st-sec ${open ? 'open' : ''}" data-stsec="${id}">
      <button class="st-head"><span class="st-head-main"><span class="st-title">${esc(title)}</span><span class="st-sub">${esc(sub)}</span></span>${ico(P_CHEV)}</button>
      <div class="st-body">${bodyHtml}</div>
    </div>`;
  }
  function stSwitch(id, label, desc, on) {
    return `<div class="st-item"><div class="st-item-main"><div class="st-item-title">${esc(label)}</div><div class="st-item-sub">${esc(desc)}</div></div><button class="st-switch ${on ? 'on' : ''}" id="${id}" role="switch" aria-checked="${on}"><span></span></button></div>`;
  }
  const SETTINGS_MENU = [
    { id: 'akun', title: 'Akun', sub: 'Nama, email, dan foto profil', icon: P_USER },
    { id: 'baca', title: 'Baca', sub: 'Lanjut otomatis, hemat data, dan kecerahan', icon: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>' },
    { id: 'notif', title: 'Notifikasi', sub: 'Chapter baru dari komik favorit', icon: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>' },
    { id: 'lencana', title: 'Lencana', sub: 'Pilih lencana yang tampil di profil', icon: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/>' },
    { id: 'privasi', title: 'Privasi', sub: 'Kebijakan privasi KomikZone', icon: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>' },
    { id: 'selera', title: 'Selera baca', sub: 'Genre favorit buat rekomendasi kamu', icon: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"/>' },
    { id: 'tentang', title: 'Tentang', sub: 'Versi aplikasi dan pembuat', icon: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>' },
  ];
  function renderSettings() {
    const root = document.getElementById('st-root');
    if (!root) return;
    root.innerHTML = `<div class="st-menu">${SETTINGS_MENU.map(m => `
      <button class="st-mrow" data-sec="${m.id}">
        <span class="st-mrow-ic">${ico(m.icon)}</span>
        <span class="st-mrow-main"><span class="st-mrow-title">${esc(m.title)}</span><span class="st-mrow-sub">${esc(m.sub)}</span></span>
        <span class="st-mrow-chev">${ico(P_CHEV)}</span>
      </button>`).join('')}</div>`;
    root.querySelectorAll('[data-sec]').forEach(b => b.onclick = () => openSettingSection(b.dataset.sec));
  }
  function openSettingSection(sec) {
    const root = document.getElementById('st-root');
    if (!root) return;
    const meta = SETTINGS_MENU.find(m => m.id === sec) || SETTINGS_MENU[0];
    const u = (auth && auth.user) || null;
    const mute = parse('kz_notif_mute', []);
    const bms = parse('kz_bookmarks', []);
    const hist = parse('kz_history', []);
    const titleOf = (slug) => { const b = bms.find(x => x.slug === slug); if (b) return b.title; const h = hist.find(x => x.mangaSlug === slug); return h ? h.title : slug; };
    const akunBody = u ? `
      <div class="st-kv"><span>Nama</span><strong>${esc(u.name || '-')}</strong></div>
      <div class="st-kv"><span>Email</span><strong>${esc(u.email || '-')}</strong></div>
      <div class="st-kv"><span>Bergabung</span><strong>${esc(fmtJoined(u.createdAt) || '-')}</strong></div>
      <button class="pf-btn ghost" id="st-avatar">Ubah avatar</button>
      <button class="pf-btn danger" id="st-logout">Keluar dari akun</button>`
      : `<p class="st-note">Kamu belum masuk. Masuk dengan Google biar data bacamu tersinkron ke akun.</p><button class="pf-btn gold" id="st-goto-profile">Masuk sekarang</button>`;
    const bacaBody = `
      ${stSwitch('st-autonext', 'Lanjut chapter otomatis', 'Otomatis pindah ke chapter berikutnya saat halaman habis digulir. Berlaku saat membuka chapter.', rawGet('kz_autonext') === '1')}
      ${stSwitch('st-saver', 'Mode hemat data', 'Gambar chapter dimuat kualitas lebih ringan. Berlaku saat membuka chapter.', rawGet('kz_saver') === '1')}
      <div class="st-item col"><div class="st-item-main"><div class="st-item-title">Kecerahan reader</div><div class="st-item-sub">Kecerahan awal saat membaca chapter: <strong id="st-bright-val">${parseInt(rawGet('kz_brightness') || '100')}%</strong></div></div>
      <input type="range" id="st-bright" min="50" max="100" step="5" value="${parseInt(rawGet('kz_brightness') || '100')}"></div>`;
    const notifBody = mute.length ? mute.map(s => `<div class="st-item"><div class="st-item-main"><div class="st-item-title">${esc(titleOf(s))}</div><div class="st-item-sub">Notifikasi chapter baru dimatikan untuk seri ini</div></div><button class="pf-btn ghost sm" data-unmute="${esc(s)}">Aktifkan</button></div>`).join('')
      : '<p class="st-note">Semua seri favoritmu notifikasinya aktif. Update chapter baru muncul di lonceng notifikasi di atas.</p>';
    const privasiBody = '<p class="st-note">Data bacamu tersimpan di perangkat ini, dan bila kamu masuk, tersinkron ke akun Google kamu. KomikZone tidak menjual data pengguna. Detail lengkapnya ada di Kebijakan Privasi.</p><button class="pf-btn ghost" id="st-privacy">Buka Kebijakan Privasi</button>';
    const taste = parse('kz_taste', []);
    const seleraBody = `<p class="st-note">Pilih genre favoritmu — genre pilihanmu didahulukan di strip genre halaman beranda.</p>
      <div class="st-chips">${GENRES_DEFAULT.map(g => `<button class="st-chip ${taste.includes(g.name) ? 'on' : ''}" data-genre="${esc(g.name)}">${esc(g.name)}</button>`).join('')}</div>
      <p class="st-note" id="st-taste-count">${taste.length} genre dipilih</p>`;
    const tentangBody = '<p class="st-note">KomikZone — baca manga, manhwa & manhua online gratis.<br>Dibuat oleh: Didi Purnomo, Mahasiswa Informatika, UIN K.H. Abdurrahman Wahid Pekalongan.</p>';
    const stNow = pfStats(); const ownerNow = !!(u && u.email === 'dknimelol@gmail.com'); const bctxNow = { ...stNow, pts: auraInfo(stNow).pts };
    const earnedList = [...(ownerNow ? SPECIAL_BADGES : []), ...earnedBadges(ownerNow, bctxNow)];
    const shownSet = new Set(shownBadgeIds(ownerNow, bctxNow));
    const lencanaBody = earnedList.length ? '<p class="st-note">Nyalakan lencana yang mau ditampilkan di profilmu — yang mati disembunyikan. Tanpa diatur, otomatis yang tampil cuma peringkat tertinggi dari tiap seri.</p>' + earnedList.map(b => { const sp = b.id === 'owner' || b.id === 'king'; const box = sp ? b.g : TIER_BOX[b.tier]; return `<div class="st-item"><span class="st-badge-ic" style="background:linear-gradient(135deg,${box[0]},${box[1]})${!sp && TIER_DARK_GLYPH[b.tier] ? ';color:#171205' : ''}">${badgeArt(b)}</span><div class="st-item-main"><div class="st-item-title">${esc(b.name)}</div><div class="st-item-sub">${esc(sp ? 'Spesial' : b.tier)} · ${esc(b.desc)}</div></div><button class="st-switch ${shownSet.has(b.id) ? 'on' : ''}" data-badgepick="${b.id}" role="switch" aria-checked="${shownSet.has(b.id)}"><span></span></button></div>`; }).join('') + '<button class="pf-btn ghost" id="st-badge-auto">Otomatis: tampilkan yang tertinggi</button>'
      : '<p class="st-note">Belum ada lencana yang diraih. Baca komik buat dapetin lencanamu!</p>';
    const bodies = { akun: akunBody, baca: bacaBody, notif: notifBody, privasi: privasiBody, selera: seleraBody, tentang: tentangBody, lencana: lencanaBody };
    root.innerHTML = `
      <div class="st-sub-head"><button class="pf-back" id="st-back" aria-label="Kembali">${ico('<path d="m15 18-6-6 6-6"/>')}</button><div><div class="st-sub-title">${esc(meta.title)}</div><div class="st-sub-sub">${esc(meta.sub)}</div></div></div>
      <div class="st-sub-body">${bodies[sec] || ''}</div>`;
    document.getElementById('st-back').onclick = () => renderSettings();
    const lo = document.getElementById('st-logout');
    if (lo) lo.onclick = () => { doLogout(false); navigate('profile'); };
    const av = document.getElementById('st-avatar');
    if (av) av.onclick = () => openAvatarModal();
    const gp = document.getElementById('st-goto-profile');
    if (gp) gp.onclick = () => navigate('profile');
    const pv = document.getElementById('st-privacy');
    if (pv) pv.onclick = () => { if (typeof showPage === 'function') showPage('privacy'); };
    const bindSwitch = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.onclick = () => {
        const on = !el.classList.contains('on');
        el.classList.toggle('on', on);
        el.setAttribute('aria-checked', String(on));
        try { localStorage.setItem(key, on ? '1' : '0'); } catch { }
      };
    };
    bindSwitch('st-autonext', 'kz_autonext');
    bindSwitch('st-saver', 'kz_saver');
    const br = document.getElementById('st-bright');
    if (br) br.oninput = () => {
      const v = document.getElementById('st-bright-val');
      if (v) v.textContent = br.value + '%';
      try { localStorage.setItem('kz_brightness', String(br.value)); } catch { }
    };
    root.querySelectorAll('[data-unmute]').forEach(b => b.addEventListener('click', () => {
      const slug = b.dataset.unmute;
      const next = parse('kz_notif_mute', []).filter(x => x !== slug);
      try { localStorage.setItem('kz_notif_mute', JSON.stringify(next)); } catch { }
      openSettingSection('notif');
      showToast('Notifikasi seri diaktifkan lagi', 1800);
    }));
    root.querySelectorAll('[data-badgepick]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.badgepick;
      const on = !b.classList.contains('on');
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
      const u2 = (auth && auth.user) || null; const ow2 = !!(u2 && u2.email === 'dknimelol@gmail.com'); const sx = pfStats(); const cx = { ...sx, pts: auraInfo(sx).pts };
      let cur = shownBadgeIds(ow2, cx);
      cur = on ? [...new Set([...cur, id])] : cur.filter(x => x !== id);
      const order = ALL_BADGES().map(x => x.id);
      cur.sort((a, c) => order.indexOf(a) - order.indexOf(c));
      try { localStorage.setItem('kz_badge_pick', JSON.stringify(cur)); } catch { }
    }));
    const bAuto = document.getElementById('st-badge-auto');
    if (bAuto) bAuto.onclick = () => { try { localStorage.removeItem('kz_badge_pick'); } catch { } openSettingSection('lencana'); showToast('Lencana diatur otomatis (tertinggi)', 1800); };
    root.querySelectorAll('[data-genre]').forEach(b => b.addEventListener('click', () => {
      const g = b.dataset.genre;
      let cur = parse('kz_taste', []);
      cur = cur.includes(g) ? cur.filter(x => x !== g) : [...cur, g];
      try { localStorage.setItem('kz_taste', JSON.stringify(cur)); } catch { }
      b.classList.toggle('on', cur.includes(g));
      const c = document.getElementById('st-taste-count');
      if (c) c.textContent = `${cur.length} genre dipilih`;
    }));
  }
  /* ─── Seni vektor lencana (digambar khusus) + aturan tampil ─── */
  const bigLetter = (t, size) => `<text x="12" y="${12 + size * 0.36}" text-anchor="middle" font-size="${size}" font-weight="900">${t}</text>`;
  const wingedTarget = (letter) => bigLetter(letter, 15);
  const bookArt = (num, star) => num ? bigLetter(num, num.length > 2 ? 11 : 12.5) : `<path d="M12 6.2C10.1 4.7 7.5 4.1 4.3 4.5v13.8c3.2-.4 5.8.2 7.7 1.7 1.9-1.5 4.5-2.1 7.7-1.7V4.5c-3.2-.4-5.8.2-7.7 1.7z"/><path fill-opacity=".45" d="M11.5 6.2h1v13.8h-1z"/>${star ? '<path d="M15.9 8.6l.85 1.75 1.95.3-1.4 1.35.3 1.95-1.7-.95-1.7.95.3-1.95-1.4-1.35 1.95-.3z"/>' : ''}`;
  const compassArt = (letter) => bigLetter(letter, 15);
  const BADGE_ART = {
    'hE': wingedTarget('E'), 'hD': wingedTarget('D'), 'hC': wingedTarget('C'), 'hB': wingedTarget('B'), 'hA': wingedTarget('A'), 'hS': wingedTarget('S'),
    'l5': bookArt('V'), 'l4': bookArt('IV'), 'l3': bookArt('III'), 'l2': bookArt('II'), 'l1': bookArt('I'),
    'aF': compassArt('F'), 'aC': compassArt('C'), 'aB': compassArt('B'), 'aA': compassArt('A'), 'aS': compassArt('S'),
    'p100': '<path d="M12 6.2C10.1 4.7 7.5 4.1 4.3 4.5v13.8c3.2-.4 5.8.2 7.7 1.7 1.9-1.5 4.5-2.1 7.7-1.7V4.5c-3.2-.4-5.8.2-7.7 1.7z"/><path fill-opacity=".45" d="M11.5 6.2h1v13.8h-1z"/>',
    'p500': '<path d="M12 3.6l2.5 5.1 5.6.8-4.05 3.95.95 5.6L12 16.4l-5 2.65.95-5.6L3.9 9.5l5.6-.8z"/>',
    'aw': '<circle cx="12" cy="12" r="4.4"/><g stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 2.6v2.5M12 18.9v2.5M2.6 12h2.5M18.9 12h2.5M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/></g>',
    'ib': '<g stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 3.4v17.2M5 7.9l14 8.2M19 7.9L5 16.1"/></g><circle cx="12" cy="12" r="2.2"/>',
    'aktif': '<path d="M12 2.8s5.9 4.9 5.9 9.9a5.9 5.9 0 0 1-11.8 0c0-1.9.8-3.3 1.9-4.6.5 1 1.2 1.8 2.2 2.2-.2-2.9.5-6.1 1.8-8.5z"/><path fill-opacity=".45" d="M12 12.6c1.15 1.25 2 2.3 2 3.55a2 2 0 1 1-4 0c0-1.25.85-2.3 2-3.55z"/>',
    'entW': '<rect x="7" y="2.8" width="10" height="18.4" rx="2.6" fill-opacity=".35"/><path d="M12 7.6l2.6 2.9h-1.8v4.2h-1.6v-4.2H9.4z"/><circle cx="12" cy="18.4" r="1.05"/>',
    'entM': bookArt('', true),
    'entH': '<rect x="6.6" y="3" width="10.8" height="18" rx="2.4" fill-opacity=".4"/><path d="M9.4 8.6h5.2M9.4 12h5.2M9.4 15.4h3.4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
    'owner': '<path fill-rule="evenodd" d="M12 2.8l7.5 2.7v6c0 4.8-3.2 8-7.5 9.7-4.3-1.7-7.5-4.9-7.5-9.7v-6zm0 5l1.55 3.1 3.4.5-2.45 2.4.55 3.4-3.05-1.6-3.05 1.6.55-3.4-2.45-2.4 3.4-.5z"/>',
    'king': '<path fill-rule="evenodd" d="M3.2 8.2l4.1 3.4L12 5.4l4.7 6.2 4.1-3.4-1.7 9.3H4.9zm8.8 3.3a1.75 1.75 0 1 0 0 3.5 1.75 1.75 0 0 0 0-3.5zM6.9 12.5a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm10.2 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"/><path d="M4.9 19.5h14.2v1.9H4.9z"/>',
  };
  function badgeArt(b) { const a = BADGE_ART[b.id]; return a ? `<svg class="ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${a}</svg>` : ico(b.icon); }
  const BADGE_SERIES = new Set(['Hunter', 'Librarian', 'Adventurer', 'Pembaca']);
  const ALL_BADGES = () => [...SPECIAL_BADGES, ...BADGES];
  function earnedBadges(isOwner, bctx) { return isOwner ? BADGES.slice() : BADGES.filter(b => b.test(bctx)); }
  function defaultBadgeIds(isOwner, bctx) {
    const earned = earnedBadges(isOwner, bctx); const best = {}; const seen = new Set(); const ids = [];
    earned.forEach(b => { if (BADGE_SERIES.has(b.group)) best[b.group] = b.id; });
    earned.forEach(b => { if (BADGE_SERIES.has(b.group)) { if (best[b.group] === b.id && !seen.has(b.group)) { seen.add(b.group); ids.push(b.id); } } else ids.push(b.id); });
    return [...(isOwner ? SPECIAL_BADGES.map(b => b.id) : []), ...ids];
  }
  function shownBadgeIds(isOwner, bctx) { const p = parse('kz_badge_pick', null); return Array.isArray(p) ? p : defaultBadgeIds(isOwner, bctx); }

  /* ─── Halaman Aura & Lencana ─── */
  let auraFilter = 'all';
  function renderAuraPage() {
    const root = document.getElementById('au-root');
    if (!root) return;
    const st = pfStats();
    const u = (auth && auth.user) || null;
    const isOwner = !!u && (u.email || '').toLowerCase() === 'dknimelol@gmail.com';
    const real = auraInfo(st);
    const aura = isOwner ? { pts: 'MAX', rank: 'National Level', next: null, pct: 100, left: 0 } : real;
    const bctx = { ...st, pts: real.pts };
    const isEarned = b => isOwner || b.test(bctx);
    const earnedCount = BADGES.filter(isEarned).length;
    const FILTERS = [['all', 'Semua'], ['mine', 'Punyaku'], ['Common', 'Common'], ['Rare', 'Rare'], ['Epic', 'Epic'], ['Legendary', 'Legendary']];
    const GROUPS = ['Hunter', 'Librarian', 'Adventurer', 'Pembaca', 'Pertama Kali', 'Spesial'];
    const visible = BADGES.filter(b => auraFilter === 'all' ? true : auraFilter === 'mine' ? isEarned(b) : b.tier === auraFilter);
    const tile = b => { const got = isEarned(b); const box = TIER_BOX[b.tier]; return `<div class="au-badge ${got ? 'got' : 'lock'} t-${b.tier.toLowerCase()}" data-aubadge="${b.id}" role="button" tabindex="0">
      <span class="au-badge-ic" style="background:linear-gradient(135deg,${box[0]},${box[1]})${TIER_DARK_GLYPH[b.tier] ? ';color:#171205' : ''}">${badgeArt(b)}</span>
      <span class="au-badge-name">${esc(b.name)}</span>
      <span class="au-badge-tier" style="color:${TIER_COLORS[b.tier]}">${esc(b.tier)}</span>
      <span class="au-badge-desc">${esc(b.desc)}</span>
    </div>`; };
    root.innerHTML = `
    <div class="pf-aura">
      <span class="pf-aura-star"><svg viewBox="0 0 24 24" fill="#FFB400" aria-hidden="true"><path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z"/></svg></span>
      <div class="pf-aura-main">
        <div class="pf-aura-top">
          <span class="pf-aura-pts"><strong>${aura.pts}</strong> Aura</span>
          <span class="pf-aura-rank">${esc(aura.rank === 'National Level' ? 'National Level' : 'Hunter ' + aura.rank)}</span>
        </div>
        <div class="pf-aura-bar"><div class="pf-aura-fill" style="width:${aura.pct}%"></div></div>
        <div class="pf-aura-sub"><span>${aura.next ? `${aura.left} aura lagi buat naik ke ${esc(aura.next.r === 'National Level' ? 'National Level' : 'Hunter ' + aura.next.r)}` : 'Kamu sudah di peringkat tertinggi. Luar biasa!'}</span></div>
      </div>
    </div>
    <div class="pf-sec-title">CARA DAPAT AURA</div>
    <div class="au-ways">
      <div class="au-way"><span class="au-way-ic">${ico(IC_BOOK)}</span><span class="au-way-txt">Baca chapter</span><strong>+10</strong></div>
      <div class="au-way"><span class="au-way-ic">${ico(IC_BM)}</span><span class="au-way-txt">Simpan bookmark</span><strong>+5</strong></div>
      <div class="au-way"><span class="au-way-ic">${ico(IC_COMPASS)}</span><span class="au-way-txt">Baca judul baru</span><strong>+2</strong></div>
      <div class="au-way"><span class="au-way-ic">${ico(IC_FLAME)}</span><span class="au-way-txt">Streak harian</span><strong>+20</strong></div>
    </div>
    <div class="pf-sec-title">LENCANA — KAMU PUNYA ${earnedCount} DARI ${BADGES.length}</div>
    <div class="au-filters">${FILTERS.map(f => `<button class="au-fchip ${auraFilter === f[0] ? 'on' : ''}" data-aufilter="${f[0]}">${f[1]}</button>`).join('')}</div>
    <p class="au-hint">Ketuk lencana buat lihat detailnya</p>
    ${GROUPS.map(g => { const items = visible.filter(b => b.group === g); if (!items.length) return ''; return `<div class="au-group"><div class="au-group-title">${esc(g)} <span>${items.filter(isEarned).length}/${items.length}</span></div><div class="au-grid">${items.map(tile).join('')}</div></div>`; }).join('') || '<div class="pf-empty">Tidak ada lencana di filter ini.</div>'}
    `;
    root.querySelectorAll('[data-aufilter]').forEach(b => b.onclick = () => { auraFilter = b.dataset.aufilter; renderAuraPage(); });
    root.querySelectorAll('[data-aubadge]').forEach(t => t.onclick = () => { const b = BADGES.find(x => x.id === t.dataset.aubadge); if (b) openBadgeDialog(b, isEarned(b)); });
  }
  function openBadgeDialog(b, got) {
    document.getElementById('au-dlg')?.remove();
    const box = TIER_BOX[b.tier];
    const ov = document.createElement('div');
    ov.className = 'pf-modal-ov';
    ov.id = 'au-dlg';
    ov.innerHTML = `<div class="pf-modal au-dlg">
      <div class="au-dlg-ic" style="background:linear-gradient(135deg,${box[0]},${box[1]})${TIER_DARK_GLYPH[b.tier] ? ';color:#171205' : ''}">${badgeArt(b)}</div>
      <div class="au-dlg-name">${esc(b.name)}</div>
      <div class="au-dlg-tier" style="color:${TIER_COLORS[b.tier]}">${esc(b.tier)}</div>
      <div class="au-dlg-status">${got ? 'Sudah didapat' : 'Belum didapat'}</div>
      <p class="au-dlg-desc">${esc(b.desc)}</p>
      <button class="pf-btn gold" id="au-dlg-close">Tutup</button>
    </div>`;
    document.body.appendChild(ov);
    document.body.style.overflow = 'hidden';
    const close = () => { ov.remove(); document.body.style.overflow = ''; };
    ov.onclick = (e) => { if (e.target === ov) close(); };
    document.getElementById('au-dlg-close').onclick = close;
  }
  window.__kzRenderProfile = () => { renderProfile(); renderSettings(); };
  window.__kzRenderAura = () => renderAuraPage();

  function init() {
    renderAccount();
    if (auth) pullMergePush();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/* Render halaman profil/pengaturan/aura bila dimuat LANGSUNG dari URL:
   routeFromPath() berjalan sebelum modul profil terdefinisi, sehingga
   render awal terlewati dan halamannya kosong — jalankan render di sini,
   setelah semua modul siap. */
if (curPg === 'profile' || curPg === 'settings') window.__kzRenderProfile?.();
if (curPg === 'aura') window.__kzRenderAura?.();
