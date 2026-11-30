(function(){
  const cssv = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
  const CL = { line:cssv('--line'), mut:cssv('--mut'), fg:cssv('--fg'), gold:cssv('--gold'), ice:cssv('--ice'), goldDim:'#8D6D1B' };
  const FONT_D = cssv('--display'), FONT_M = cssv('--mono');
  const DATA = JSON.parse(document.getElementById('plan-data').textContent);
  const PLAN = DATA.dias, SEM = DATA.sem;
  const $ = s => document.querySelector(s);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // ---------- state ----------
  const S = { week: 1, day: 1, prog: {} }; // prog["w1"]["d1|i|j"] = {kg, r, ok}
  const isDeload = w => /descarga/i.test(SEM[w-1][1]);
  const setsFor = (w, s) => isDeload(w) ? Math.max(1, Math.ceil(s/2)) : s;
  // Cómo cambia cada ejercicio con la semana: reps, variante, serie extra y ejercicio añadido
  const REPS_OFF = [2,1,0,0,-1,0];
  const shiftReps = (r, off) => off ? r.replace(/\d+/g, m => String(Math.max(3, parseInt(m,10)+off))) : r;
  function exFor(w, d){
    const off = REPS_OFF[w-1] || 0, deload = isDeload(w), out = [];
    d.ex.forEach((x, i) => {
      let [name, mus, series, reps, rir, tempo, rest, tec, alt] = x, tag = '', note = '';
      const variant = w === 4 && i >= 2 && alt && alt !== '—';
      if (variant) { tag = 'VARIANTE'; note = 'Variante de esta semana (antes: ' + name + '). Cambia el ángulo para estimular fibras nuevas.'; [name, alt] = [alt, name]; }
      let n = setsFor(w, series);
      if (w === 4 && i === 0 && !deload) { n += 1; tag = tag || '+1 SERIE'; note = note || 'Semana de sobrecarga: una serie más que en la semana 3.'; }
      if (deload) { rir = '3–4'; } else if (w === 1) { rir = '2–3'; }
      if (w === 3 && i < 2) note = note || 'Si llegaste al tope del rango en todas las series, sube 2,5–5 % de peso.';
      if (w === 5 && i === d.ex.length-1) { tag = tag || 'DROP SET'; note = note || 'Última serie a RIR 0 y al terminar baja 25 % el peso y haz otra al fallo técnico.'; }
      out.push({ i, name, mus, n, reps: deload ? reps : shiftReps(reps, off), rir, tempo, rest, tec, alt, tag, note });
    });
    if ((w === 4 || w === 5) && d.ex.length > 1) {
      const src = d.ex.find((x, i) => i > 0 && x[8] && x[8] !== '—') || d.ex[1];
      out.push({ i: d.ex.length, name: src[8] && src[8] !== '—' ? src[8] : src[0], mus: src[1], n: 3, reps: shiftReps(src[3], REPS_OFF[w-1]), rir: w === 5 ? '0–1' : '1–2', tempo: src[5], rest: src[6], tec: 'Ejercicio añadido esta semana para sumar volumen al músculo de este día. Misma técnica que ' + src[0].toLowerCase() + ', carga moderada.', alt: src[0], tag: 'AÑADIDO', note: '' });
    }
    return out;
  }
  const wk = w => (S.prog['w'+w] = S.prog['w'+w] || {});
  const key = (d,i,j) => d+'|'+i+'|'+j;

  // ---------- guardado en el servidor ----------
  const timers = {};
  let loaded = false;
  function setSave(txt, ok){ const n = $('#saveState'); n.classList.toggle('ok', !!ok); n.querySelector('span').textContent = txt; }
  function persist(w){
    if (!loaded) return;
    setSave('Guardando…', false);
    clearTimeout(timers[w]);
    timers[w] = setTimeout(async () => {
      try {
        const r = await fetch('api/progreso.php', { method:'POST', headers:{'Content-Type':'application/json','X-CSRF':window.FORJA_CSRF}, body: JSON.stringify({semana:w, sets: wk(w)}) });
        if (r.status === 401) { setSave('Tu sesión venció. Vuelve a entrar para guardar.', false); return; }
        if (!r.ok) throw new Error(r.status);
        setSave('Guardado en tu cuenta', true);
      } catch(e) { setSave('No se pudo guardar. Revisa tu conexión; se reintentará con tu próximo cambio.', false); }
    }, 600);
  }
  function persistState(){ try { localStorage.setItem('forja-pos', JSON.stringify({week:S.week, day:S.day})); } catch(e){} }
  async function initStore(){
    try { const v = JSON.parse(localStorage.getItem('forja-pos') || 'null'); if (v) { S.week = v.week || 1; S.day = v.day || 1; } } catch(e){}
    renderAll();
    try {
      const r = await fetch('api/progreso.php', { headers:{'Accept':'application/json'} });
      if (r.status === 401) { location.href = 'entrar.php'; return; }
      const d = await r.json();
      S.prog = d.progreso || {};
      loaded = true; setSave('Guardado en tu cuenta', true); renderAll();
    } catch(e) { setSave('No se pudo cargar tu progreso. Recarga la página.', false); }
  }

  // ---------- metrics ----------
  function dayStats(w, d){
    const day = PLAN[d-1]; let tot = 0, done = 0, vol = 0;
    exFor(w, day).forEach(x => { const i = x.i; for (let j = 0; j < x.n; j++) { tot++; const v = wk(w)[key(d,i,j)]; if (v && v.ok) { done++; vol += (parseFloat(v.kg)||0) * (parseInt(v.r)||0); } } });
    return { tot, done, vol };
  }
  function weekStats(w){ let tot=0,done=0,vol=0,days=0; for (let d=1; d<=PLAN.length; d++){ const s = dayStats(w,d); tot+=s.tot; done+=s.done; vol+=s.vol; if (s.tot && s.done===s.tot) days++; } return {tot,done,vol,days}; }
  const fmt = n => Math.round(n).toLocaleString('es-MX');

  // ---------- render: hero ----------
  function renderHero(){
    const s = weekStats(S.week), p = s.tot ? s.done/s.tot : 0, c = 2*Math.PI*48;
    $('#ringArc').setAttribute('stroke-dasharray', (p*c).toFixed(1)+' '+c.toFixed(1));
    $('#ringPct').textContent = Math.round(p*100)+'%';
    $('#ringWk').textContent = 'SEMANA ' + S.week;
    $('#ringSvg').setAttribute('aria-label', 'Semana ' + S.week + ': ' + Math.round(p*100) + '% completado');
    $('#heroPhase').textContent = SEM[S.week-1][1];
    $('#heroPhaseTxt').textContent = SEM[S.week-1][2];
    $('#kSets').textContent = s.done; $('#kVol').textContent = fmt(s.vol); $('#kDays').textContent = s.days+'/'+PLAN.length;
  }

  // ---------- render: plan ----------
  function renderWeeks(){
    const box = $('#weeks'); box.replaceChildren();
    SEM.forEach(([n, fase]) => {
      const b = el('button','wk'); b.type='button'; b.setAttribute('aria-pressed', String(n===S.week));
      if (isDeload(n)) b.classList.add('deload');
      b.append(el('b',null,'S'+n), el('small',null,fase));
      const s = weekStats(n), bar = el('span','bar'); bar.style.width = (s.tot? s.done/s.tot*100:0)+'%'; b.append(bar);
      b.addEventListener('click', () => { S.week = n; persistState(); renderAll(); });
      box.append(b);
    });
    const ph = $('#phase'); ph.replaceChildren();
    const [n, fase, det] = SEM[S.week-1];
    const t = el('span','tag','S'+n+' · '+fase.toUpperCase()); const p = el('p',null,det); p.style.fontSize='14px';
    ph.append(t, p);
    if (isDeload(S.week)) { const q = el('p','mut','Las series ya están reducidas a la mitad en esta semana.'); q.style.fontSize='13px'; ph.append(q); }
  }

  function renderDays(){
    const box = $('#days'); box.replaceChildren();
    PLAN.forEach(d => {
      const b = el('button','day'); b.type='button'; b.setAttribute('aria-pressed', String(d.n===S.day));
      const s = dayStats(S.week, d.n); if (s.tot && s.done===s.tot) b.classList.add('done');
      b.append(el('b',null,'D'+d.n+(s.tot&&s.done===s.tot?' ✓':'')), el('small',null,d.t.charAt(0)+d.t.slice(1).toLowerCase()));
      b.addEventListener('click', () => { S.day = d.n; persistState(); renderSession(); renderDays(); });
      box.append(b);
    });
  }

  const checkSvg = () => { const ns='http://www.w3.org/2000/svg', s=document.createElementNS(ns,'svg'); s.setAttribute('width','20'); s.setAttribute('height','20'); s.setAttribute('viewBox','0 0 24 24'); s.setAttribute('fill','none'); s.setAttribute('stroke','currentColor'); s.setAttribute('stroke-width','2.6'); s.setAttribute('stroke-linecap','round'); s.setAttribute('stroke-linejoin','round'); s.setAttribute('aria-hidden','true'); const p=document.createElementNS(ns,'path'); p.setAttribute('d','M5 12l5 5 9-10'); s.append(p); return s; };

  function renderSession(){
    const d = PLAN[S.day-1], w = S.week, st = dayStats(w, d.n);
    const head = $('#sessHead'); head.replaceChildren();
    const ey = el('div','eyebrow','Semana '+w+' · Día '+d.n);
    const h = el('h3',null,d.t); h.style.fontSize='30px';
    const sub = el('div',null,d.s); sub.style.cssText='color:var(--gold);font-weight:600';
    const chips = el('div','chips');
    chips.append(el('span','chip',d.dur), el('span','chip',d.ex.length+' ejercicios'), el('span','chip num',st.done+'/'+st.tot+' series'));
    if (d.p) chips.append(el('span','chip gold','PRIORIDAD'));
    const obj = el('p',null,d.obj); obj.style.cssText='font-size:14px;color:#D6D4CE';
    head.append(ey,h,sub,chips,obj);

    const list = $('#exList'); list.replaceChildren();
    // Calentamiento primero
    const wuCard = el('article','panel wu'); wuCard.append(el('div','eyebrow','Primero: calentamiento'));
    const wuList = el('div','wu-list');
    d.wu.forEach((t, idx) => {
      const k = key(d.n, 90, idx), on = !!(wk(w)[k]||{}).ok;
      const b = el('button','wu-item'); b.type='button'; b.setAttribute('aria-pressed', String(on));
      b.append(el('span','wu-n', String(idx+1)), el('span','wu-t', t), (()=>{ const c = el('span','wu-c'); c.append(checkSvg()); return c; })());
      b.addEventListener('click', () => { const ok = !(wk(w)[k]||{}).ok; wk(w)[k] = {ok}; persist(w); b.setAttribute('aria-pressed', String(ok)); });
      wuList.append(b);
    });
    wuCard.append(wuList); list.append(wuCard);
    const ch = exFor(w, d).filter(x => x.tag || x.note);
    if (ch.length) { const cw = el('div','chg'); cw.append(el('b',null,'CAMBIA ESTA SEMANA')); ch.forEach(x => cw.append(el('span',null,x.name + (x.tag ? ' · ' + x.tag.toLowerCase() : '')))); list.append(cw); }
    exFor(w, d).forEach(X => {
      const { i, name, mus, n, reps, rir, tempo, rest, tec, alt } = X;
      const card = el('article','panel ex');
      const top = el('div','ex-top'); const num = el('div','ex-n', String(i+1).padStart(2,'0'));
      const info = el('div'); info.style.minWidth='0';
      info.append(el('div','ex-name',name), el('span','mtag',mus.toUpperCase())); if (X.tag) info.append(el('span','chip gold vtag',X.tag));
      top.append(num, info);
      const rx = el('div','rx'); rx.append(el('span','big',n+' × '+reps), el('span',null,'RIR '+rir), el('span',null,'Tempo '+tempo), el('span',null,'Descanso '+rest));
      const tcx = el('p','ex-tec',tec); const al = el('p','ex-alt','Alternativa: '+alt);
      const sets = el('div','sets'); let allOk = true;
      for (let j = 0; j < n; j++) {
        const k = key(d.n,i,j), v = wk(w)[k] || {}, prev = w>1 ? (S.prog['w'+(w-1)]||{})[k] : null;
        if (!v.ok) allOk = false;
        const row = el('div','set');
        const idb = 's-'+w+'-'+d.n+'-'+i+'-'+j;
        const lb = el('label',null,'S'+(j+1)); lb.htmlFor = idb+'-kg';
        const kg = el('input'); kg.id = idb+'-kg'; kg.inputMode='decimal'; kg.placeholder = prev && prev.kg ? 'kg (antes '+prev.kg+')' : 'kg'; kg.value = v.kg || ''; kg.setAttribute('aria-label', name+', serie '+(j+1)+', kilos');
        const rp = el('input'); rp.id = idb+'-r'; rp.inputMode='numeric'; rp.placeholder = prev && prev.r ? 'reps (antes '+prev.r+')' : 'reps '+reps; rp.value = v.r || ''; rp.setAttribute('aria-label', name+', serie '+(j+1)+', repeticiones');
        const tk = el('button','tick'); tk.type='button'; tk.setAttribute('aria-pressed', String(!!v.ok)); tk.setAttribute('aria-label','Marcar serie '+(j+1)+' de '+name+' como hecha'); tk.append(checkSvg());
        const upd = (patch) => { wk(w)[k] = Object.assign({}, wk(w)[k] || {}, patch); persist(w); };
        kg.addEventListener('input', () => upd({kg: kg.value.trim()}));
        rp.addEventListener('input', () => upd({r: rp.value.trim()}));
        tk.addEventListener('click', () => { const ok = !(wk(w)[k]||{}).ok; upd({ok}); tk.setAttribute('aria-pressed', String(ok)); refreshCounts(); });
        row.append(lb, kg, rp, tk); sets.append(row);
      }
      if (allOk) card.classList.add('complete');
      card.append(top, rx, tcx); if (X.note) card.append(el('p','ex-note',X.note)); card.append(al, sets);
      list.append(card);
    });
    if (d.fin) { const f = el('div','fin'); f.append(el('b',null,'FINISHER FST-7'), document.createTextNode(isDeload(w) ? 'Semana de descarga: hoy no hay finisher.' : (w===1 ? 'Semana 1: sin finisher. Empieza en la semana 2. · ' + d.fin : d.fin))); list.append(f); }

    const side = $('#side'); side.replaceChildren();
    const ks = el('ul'); d.k.forEach(t => ks.append(el('li',null,t)));
    side.append(el('div','eyebrow','Claves de la sesión'), ks, el('p','quote','“'+d.fr+'”'));
  }

  function refreshCounts(){ renderHero(); renderWeeks(); renderDays(); renderProgress();
    const d = PLAN[S.day-1]; const cards = document.querySelectorAll('#exList .ex');
    d.ex.forEach((x,i) => { const n = setsFor(S.week,x[2]); let ok = true; for (let j=0;j<n;j++){ const v = wk(S.week)[key(d.n,i,j)]; if (!v||!v.ok) ok=false; } if (cards[i]) cards[i].classList.toggle('complete', ok); });
    const st = dayStats(S.week, d.n); const c = document.querySelector('#sessHead .chip.num'); if (c) c.textContent = st.done+'/'+st.tot+' series';
  }

  // ---------- render: progress ----------
  function renderProgress(){
    const vals = SEM.map(([n]) => weekStats(n).vol), max = Math.max(1, ...vals);
    const W = 600, H = 260, pl = 48, pb = 34, pt = 22, bw = (W-pl-16)/6;
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 '+W+' '+H); svg.setAttribute('role','img'); svg.setAttribute('aria-label','Volumen por semana: '+vals.map((v,i)=>'S'+(i+1)+' '+fmt(v)+' kg').join(', '));
    const mk = (t, a) => { const n = document.createElementNS(ns,t); for (const k in a) n.setAttribute(k,a[k]); return n; };
    const nice = (() => { const raw = max/4, p = Math.pow(10, Math.floor(Math.log10(raw))); const m = raw/p; return (m<=1?1:m<=2?2:m<=5?5:10)*p; })();
    const top = nice*4, y = v => pt + (H-pt-pb) * (1 - v/top);
    for (let g = 0; g <= 4; g++) { const v = nice*g; svg.append(mk('line',{x1:pl,x2:W-8,y1:y(v),y2:y(v),stroke:CL.line,'stroke-width':1})); const t = mk('text',{x:pl-8,y:y(v)+4,'text-anchor':'end','font-size':11,fill:CL.mut,'font-family':FONT_M}); t.textContent = max<=1 && g>0 ? '' : fmt(v); svg.append(t); }
    vals.forEach((v,i) => {
      const x = pl + 8 + i*bw, bh = Math.max(0, (H-pt-pb) - (y(v)-pt)), col = isDeload(i+1) ? CL.ice : (i+1===S.week ? CL.gold : CL.goldDim);
      svg.append(mk('rect',{x, y:y(v), width:bw-16, height:Math.max(bh, v>0?2:0), rx:5, fill:col}));
      const lab = mk('text',{x:x+(bw-16)/2,y:H-12,'text-anchor':'middle','font-size':12,fill:CL.fg,'font-family':FONT_D}); lab.textContent = 'S'+(i+1); svg.append(lab);
      if (v>0){ const vt = mk('text',{x:x+(bw-16)/2,y:y(v)-6,'text-anchor':'middle','font-size':11,fill:CL.fg,'font-family':FONT_M}); vt.textContent = fmt(v); svg.append(vt); }
    });
    $('#chart').replaceChildren(svg);
    if (max <= 1) { const p = el('p','mut','Aún no hay series marcadas. Marca tu primera serie en el plan y aquí aparecerá tu volumen.'); p.style.cssText='font-size:13px;margin-top:10px'; $('#chart').append(p); }

    const heat = $('#heat'); heat.replaceChildren(); heat.append(el('span'));
    PLAN.forEach(d => { const s = el('span',null,'D'+d.n); s.style.textAlign='center'; heat.append(s); });
    SEM.forEach(([n]) => {
      heat.append(el('span',null,'S'+n));
      PLAN.forEach(d => { const s = dayStats(n,d.n), c = el('div','cell'); const full = s.tot && s.done===s.tot; c.style.background = full ? 'var(--gold)' : s.done ? '#6B5413' : 'var(--surface-2)'; if (full) c.textContent='✓'; c.title = 'Semana '+n+', día '+d.n+': '+s.done+'/'+s.tot+' series'; heat.append(c); });
    });
  }

  function renderAll(){ renderHero(); renderWeeks(); renderDays(); renderSession(); renderProgress(); }

  initStore();
})();
