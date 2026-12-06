// Control de calidad automático de un HTML de diseño (antes de enseñarlo).
// Uso: node scripts/qa.js archivo.html [selector=.s] [margen=40]
// Revisa en cada pieza:
//  1. Texto fuera del lienzo o dentro del margen de seguridad (cortes).
//  2. Textos que se enciman entre sí.
//  3. Texto encimado sobre elementos marcados con data-protect (cara, objeto principal).
//  4. Fuentes que no cargaron (fallback) y tamaños de texto < 22px.
//  5. Imágenes que no cargaron o se ven pixeladas (ampliadas > 1.6x).
// Sale con código 1 si hay errores. Las advertencias no bloquean.
const { chromium } = require('playwright'); const path = require('path');
const [file, sel = '.s', M = '40'] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1200, height: 2000 } });
  await p.goto('file://' + path.resolve(file)); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1200);
  const r = await p.evaluate(([sel, M]) => {
    const out = []; const fam = new Set();
    document.querySelectorAll(sel).forEach((s, i) => {
      const S = s.getBoundingClientRect(); const tag = `pieza ${i + 1}`;
      const boxes = [];
      const tw = document.createTreeWalker(s, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() ? 1 : 2 });
      while (tw.nextNode()) { const n = tw.currentNode, e = n.parentElement; if (getComputedStyle(e).visibility === 'hidden') continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        for (const R of rg.getClientRects()) if (R.width > 2 && R.height > 2) boxes.push({ e, R, t: n.textContent.trim().slice(0, 28) }); }
      for (const { e, R, t } of boxes) {
        const cs = getComputedStyle(e); fam.add(cs.fontWeight + '|' + cs.fontFamily.split(',').map(x=>x.trim().replace(/"/g,'')).find(x=>!x.startsWith('-')) || ''.replace(/"/g, ''));
        if (R.left < S.left || R.right > S.right || R.top < S.top || R.bottom > S.bottom) out.push(['ERROR', tag, `texto cortado por el borde: "${t}"`]);
        else if (R.left < S.left + M || R.right > S.right - M || R.top < S.top + M || R.bottom > S.bottom - M) out.push(['AVISO', tag, `texto pegado al borde (<${M}px): "${t}"`]);
        if (parseFloat(cs.fontSize) < 22) out.push(['AVISO', tag, `texto chico (${cs.fontSize}) ilegible en celular: "${t}"`]);
      }
      for (let x = 0; x < boxes.length; x++) for (let y = x + 1; y < boxes.length; y++) {
        const A = boxes[x], B = boxes[y]; if (A.e === B.e) continue;
        const blk = e => { while (e && getComputedStyle(e).display === 'inline') e = e.parentElement; return e; };
        if (blk(A.e) === blk(B.e)) continue; // mismo párrafo: interlineado apretado a propósito
        if (A.e.closest('[data-overlap-ok]') || B.e.closest('[data-overlap-ok]')) continue;
        const SCR = /Vibes|Script|Pinyon|Allura|Signature|Caveat|Apple|Delafield|Parisienne|Brush|Sacramento|Pacifico/i;
        const scr = SCR.test(getComputedStyle(A.e).fontFamily) || SCR.test(getComputedStyle(B.e).fontFamily);
        const w = Math.min(A.R.right, B.R.right) - Math.max(A.R.left, B.R.left), h = Math.min(A.R.bottom, B.R.bottom) - Math.max(A.R.top, B.R.top);
        if (w > 8 && h > 8) out.push([scr ? 'AVISO' : 'ERROR', tag, `textos encimados${scr ? ' (script decorativo: revisa a ojo)' : ''}: "${A.t}" / "${B.t}"`]);
      }
      s.querySelectorAll('[data-protect]').forEach(pr => { const P = pr.getBoundingClientRect();
        for (const { R, t } of boxes) { const w = Math.min(P.right, R.right) - Math.max(P.left, R.left), h = Math.min(P.bottom, R.bottom) - Math.max(P.top, R.top);
          if (w > 6 && h > 6) out.push(['ERROR', tag, `texto sobre zona protegida (${pr.dataset.protect}): "${t}"`]); } });
      s.querySelectorAll('img').forEach(im => { if (!im.complete || !im.naturalWidth) out.push(['ERROR', tag, `imagen no cargó: ${im.getAttribute('src')}`]);
        else { const k = im.getBoundingClientRect().width / im.naturalWidth; if (k > 1.6) out.push(['AVISO', tag, `imagen ampliada ${k.toFixed(1)}x (se verá borrosa): ${im.getAttribute('src')}`]); } });
    });
    const faltan = [...fam].map(x => x.split('|')).filter(([w, f]) => !/^(serif|sans-serif|monospace|cursive|system-ui|emoji)$/i.test(f) && ![...document.fonts].some(ff => ff.family.replace(/"/g, '') === f && ff.status === 'loaded'));
    [...new Set(faltan.map(x => x[1]))].forEach(f => out.push(['ERROR', 'fuentes', `no cargó la fuente "${f}" (se ve una de reemplazo)`]));
    return out;
  }, [sel, +M]);
  await b.close();
  if (!r.length) { console.log('QA ok: sin cortes, encimados ni fuentes faltantes'); return; }
  r.forEach(x => console.log(x.join(' · ')));
  const err = r.filter(x => x[0] === 'ERROR').length; console.log(`\n${err} errores, ${r.length - err} avisos`); process.exit(err ? 1 : 0);
})();
