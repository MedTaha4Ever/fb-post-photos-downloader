// ==UserScript==
// @name         Facebook Post Photos Downloader
// @namespace    tahaprod
// @version      1.2
// @author       MedTaha4Ever
// @license      MIT
// @homepageURL  https://github.com/MedTaha4Ever/fb-post-photos-downloader
// @supportURL   https://github.com/MedTaha4Ever/fb-post-photos-downloader/issues
// @description  Download every photo of a Facebook post (full size) in one click, from the photo viewer.
// @match        https://www.facebook.com/*
// @match        https://web.facebook.com/*
// @grant        GM_download
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ---------- settings ----------
  const MAX_PHOTOS = 200;          // safety limit
  const WAIT_NEXT_MS = 10000;      // max wait for the next photo to load
  const PAUSE_MS = 700;            // pause between photos (be gentle with FB)
  const FILE_PREFIX = 'fb_photo';  // files: fb_photo_2026-11-30_1030_01.jpg ...

  // Labels of the "Next" arrow in the viewer (English / French / Arabic)
  const NEXT_LABELS = ['Next photo', 'Next', 'Photo suivante', 'Suivant', 'الصورة التالية', 'التالي'];

  let running = false;
  let stopRequested = false;

  // ---------- UI ----------
  const btn = document.createElement('button');
  btn.textContent = '⬇ Download all photos';
  Object.assign(btn.style, {
    position: 'fixed', bottom: '20px', left: '20px', zIndex: 2147483647,
    padding: '10px 14px', background: '#1877f2', color: '#fff', border: 'none',
    borderRadius: '8px', font: 'bold 14px sans-serif', cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(0,0,0,.4)', display: 'none'
  });
  document.body.appendChild(btn);

  const toast = document.createElement('div');
  Object.assign(toast.style, {
    position: 'fixed', bottom: '70px', left: '20px', zIndex: 2147483647,
    padding: '8px 12px', background: 'rgba(0,0,0,.85)', color: '#fff',
    borderRadius: '6px', font: '13px sans-serif', display: 'none', maxWidth: '320px'
  });
  document.body.appendChild(toast);

  function say(msg, ms) {
    toast.textContent = msg;
    toast.style.display = 'block';
    clearTimeout(say._t);
    if (ms) say._t = setTimeout(() => (toast.style.display = 'none'), ms);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- find the big photo in the viewer ----------
  function getViewerImage() {
    // Facebook marks the main viewer image like this
    let imgs = [...document.querySelectorAll('img[data-visualcompletion="media-vc-image"]')];
    if (!imgs.length) {
      // fallback: biggest fbcdn image on screen
      imgs = [...document.querySelectorAll('img')].filter((i) => /fbcdn|scontent/.test(i.src));
    }
    imgs = imgs.filter((i) => i.offsetWidth > 150 && i.offsetHeight > 150);
    if (!imgs.length) return null;
    imgs.sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight);
    return imgs[0];
  }

  // a stable key for the current photo (photo id from URL, else image path)
  function currentKey(img) {
    const m = location.href.match(/[?&]fbid=(\d+)/) || location.href.match(/\/photos\/[^/]+\/(\d+)/);
    if (m) return 'id:' + m[1];
    return img ? 'src:' + img.src.split('?')[0] : null;
  }

  // ---------- go to next photo ----------
  function clickNext() {
    // 1) aria-label of the arrow button
    for (const label of NEXT_LABELS) {
      const el = document.querySelector(`[aria-label="${label}"][role="button"], [aria-label="${label}"]`);
      if (el && el.offsetParent !== null) { el.click(); return true; }
    }
    // 2) fallback: right arrow key (the viewer supports it)
    const ev = { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, which: 39, bubbles: true };
    document.dispatchEvent(new KeyboardEvent('keydown', ev));
    document.dispatchEvent(new KeyboardEvent('keyup', ev));
    return true;
  }

  async function waitForChange(oldSrc) {
    const t0 = Date.now();
    while (Date.now() - t0 < WAIT_NEXT_MS) {
      await sleep(250);
      const img = getViewerImage();
      if (img && img.src && img.src !== oldSrc && img.complete && img.naturalWidth > 0) return img;
    }
    return null;
  }

  // ---------- download ----------
  function stamp() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  }

  function download(url, name) {
    return new Promise((resolve) => {
      GM_download({
        url, name, saveAs: false,
        onload: () => resolve(true),
        onerror: (e) => { console.warn('[FB DL] failed', name, e); resolve(false); },
        ontimeout: () => resolve(false)
      });
    });
  }

  // ---------- main ----------
  async function run() {
    let img = getViewerImage();
    if (!img || !isMultiPhotoPostOpen()) {
      say('Open the FIRST photo of a multi-photo post first (click on it), then press the button again.', 6000);
      return;
    }
    const startSet = getSet();   // stop if the viewer leaves this post

    running = true; stopRequested = false;
    btn.textContent = '■ Stop';
    btn.style.background = '#e41e3f';

    const seen = new Set();
    const tag = stamp();
    let count = 0, failed = 0;

    while (!stopRequested && count < MAX_PHOTOS) {
      const key = currentKey(img);
      if (seen.has(key)) break;            // looped back to the first photo → done
      seen.add(key);

      count++;
      const ext = (img.src.split('?')[0].match(/\.(jpe?g|png|webp)$/i) || [, 'jpg'])[1];
      const name = `${FILE_PREFIX}_${tag}_${String(count).padStart(2, '0')}.${ext}`;
      say(`Downloading photo ${count}…`);
      if (!(await download(img.src, name))) failed++;

      await sleep(PAUSE_MS);
      const oldSrc = img.src;
      clickNext();
      img = await waitForChange(oldSrc);
      if (!img) break;                     // no next photo → done
      if (getSet() !== startSet) break;    // moved out of the post → done
    }

    running = false;
    btn.textContent = '⬇ Download all photos';
    btn.style.background = '#1877f2';
    say(`Done: ${count - failed} photo(s) downloaded` + (failed ? `, ${failed} failed` : '') + '.', 8000);
  }

  // ---------- show the button only when a photo is open in the viewer ----------
  // The "set" value in the photo URL tells what the photo belongs to.
  // Multi-photo posts use set=pcb.<post id>; profile pictures, albums and
  // single-photo posts use other values (a., gm., ...) or none.
  function getSet() {
    const m = location.href.match(/[?&]set=([^&#]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  function hasNextArrow() {
    return NEXT_LABELS.some((label) => {
      const el = document.querySelector(`[aria-label="${label}"]`);
      return el && el.offsetParent !== null;
    });
  }

  function isMultiPhotoPostOpen() {
    return /\/photo\/?\?|\/photo\.php|\/photos\//.test(location.href)
      && getSet().startsWith('pcb.')
      && hasNextArrow()
      && !!getViewerImage();
  }

  setInterval(() => {
    // Facebook changes pages without reloading, so check twice a second
    const show = running || isMultiPhotoPostOpen();
    btn.style.display = show ? 'block' : 'none';
    if (!show) toast.style.display = 'none';
  }, 500);

  btn.addEventListener('click', () => {
    if (running) { stopRequested = true; say('Stopping…'); }
    else run();
  });
})();
