  // ---------- módulos en la app con cuenta: cola propia de cambios (api/modulos.php). Lo que no llega queda en el dispositivo y se reintenta ----------
  const MQKEY = 'rir-modpend-' + UID;
  const MODB = (() => {
    let Q = {}; try { Q = JSON.parse(localStorage.getItem(MQKEY) || '{}') || {}; } catch (e) {}
    const q = m => Q[m] = Q[m] || { marca: null, c: {} }, lleno = {}, ocupado = {}, reloj = {}, fallo = {}, tope = {};
    const hay = m => Object.keys(q(m).c).length > 0;
    const anota = () => { if (salido) return; try { if (Object.keys(MOD).some(hay)) localStorage.setItem(MQKEY, JSON.stringify(Q)); else localStorage.removeItem(MQKEY); } catch (e) {} };
    const pide = async url => { const r = await fetch('api/modulos.php?' + url, { headers: { Accept: 'application/json' }, cache: 'no-store' }); if (r.status === 401) { location.href = 'entrar.php'; throw new Error(401); } if (!r.ok) throw new Error(r.status); return r.json(); };
    async function rango(m, desde, hasta){ const R = {}; let d = desde, p, uno; do { p = await pide('m=' + m + '&desde=' + encodeURIComponent(d) + (hasta ? '&hasta=' + encodeURIComponent(hasta) : '')); uno = uno || p; Object.assign(R, Array.isArray(p.registros) ? {} : p.registros); d = p.sigue; } while (d); return [R, uno]; }
    const encima = m => { const c = q(m).c; for (const k in c) if (c[k].v === null) delete MOD[m].R[k]; else MOD[m].R[k] = copy(c[k].v); };
    const luego = (m, ms) => { clearTimeout(reloj[m]); reloj[m] = setTimeout(() => envia(m), ms); };
    function texto(m){ const n = Object.keys(q(m).c).length; MOD[m].aviso = lleno[m] && Object.keys(lleno[m]).length ? 'Llegaste al límite de ' + tope[m] + ' registros. Lo nuevo sigue en este dispositivo: borra algo antiguo para que quepa.' : fallo[m] && n ? 'Sin conexión: ' + plural(n, 'cambio espera', 'cambios esperan') + ' en este dispositivo y se enviará solo.' : MOD[m].aviso2 || ''; }
    async function envia(m, extra){
      if (salido || !MOD[m].si || q(m).marca === null) return; if (ocupado[m]) { ocupado[m] = 2; return; }
      lleno[m] = lleno[m] || {}; const c = q(m).c, manda = {}; let tam = 0; for (const k of Object.keys(c)) { if (lleno[m][k]) continue; const t = JSON.stringify(c[k]).length; if (Object.keys(manda).length >= 100 || (tam += t) > 300000) break; manda[k] = copy(c[k]); }
      if (!Object.keys(manda).length) return; ocupado[m] = 1; setSave('Guardando…', false); let sigue = false;
      try {
        const r = await fetch('api/modulos.php', Object.assign({ method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': window.FORJA_CSRF }, body: JSON.stringify({ m, marca: q(m).marca, cambios: manda }) }, extra || {}));
        if (r.status === 401) { location.href = 'entrar.php'; return; } const d = await r.json().catch(() => ({}));
        if (r.status === 409 || d.sin_permiso) { q(m).c = {}; anota(); ocupado[m] = 0; await modCargar(m); setSave(d.error || 'Se cargó la versión actual.', false); return; }
        if (!r.ok) throw new Error(r.status);
        fallo[m] = 0; tope[m] = d.max; const act = d.actuales || {}, no = new Set(d.sin_sitio || []); MOD[m].aviso2 = (d.invalidas || []).length ? 'Un dato no se pudo guardar porque no era válido.' : '';
        for (const k in manda) { if (no.has(k)) { lleno[m][k] = 1; continue; } if (!c[k]) continue; if (igual(c[k].v, manda[k].v)) { delete c[k]; if (act[k]) MOD[m].R[k] = act[k]; else if ((d.invalidas || []).includes(k)) delete MOD[m].R[k]; } else c[k].b = act[k] || manda[k].v; }
        if (Object.keys(manda).some(k => manda[k].v === null)) lleno[m] = {};   // se liberó sitio
        anota(); texto(m); sigue = Object.keys(c).some(k => !lleno[m][k]); if (!sigue && !hayPendiente()) setSave('Guardado en tu cuenta', true); modPintar(m);
      } catch (e) { fallo[m] = (fallo[m] || 0) + 1; texto(m); setSave('Sin conexión: lo que anotes se guarda en este dispositivo y se enviará solo.', false); modPintar(m); luego(m, Math.min(60000, 2000 * 2 ** Math.min(fallo[m], 5))); }
      finally { const otra = ocupado[m] === 2; ocupado[m] = 0; if (otra || sigue) luego(m, 50); }
    }
    window.addEventListener('online', () => Object.keys(MOD).forEach(m => { if (!MOD[m].listo) modCargar(m); else if (hay(m)) luego(m, 0); }));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Object.keys(MOD).forEach(m => { if (hay(m)) envia(m, { keepalive: true }); }); });
    return {
      async cargar(m){
        const x = MOD[m]; if (window.FORJA_MODULOS && !window.FORJA_MODULOS[m] && !x.pedido) { x.si = false; x.R = {}; if (hay(m)) { q(m).c = {}; anota(); } return; }
        const corte = m === 'nutri' ? NUT.masDias(hoyISO(), -62) : '', partes = m === 'nutri' ? [['', 'd|'], ['d|' + corte, 'd}'], ['d}', '']] : [['', '']], R = {}; let uno;
        for (const [a, b] of partes) { const [r, p] = await rango(m, a, b); uno = uno || p; if (!p.permitido) { x.si = false; x.R = {}; q(m).c = {}; anota(); return; } Object.assign(R, r); }
        if (q(m).marca !== null && q(m).marca !== uno.borrado) q(m).c = {};   // se borró desde otro dispositivo: lo pendiente también
        q(m).marca = uno.borrado; tope[m] = uno.max; lleno[m] = {}; x.si = true; x.R = R; x.desde = corte; encima(m); anota(); texto(m); if (hay(m)) luego(m, 0);
      },
      async atras(m, f){ const [R] = await rango(m, 'd|' + f, 'd|' + MOD[m].desde); MOD[m].R = Object.assign(R, MOD[m].R); encima(m); },
      guardar(m, c){ const p = q(m).c; for (const k in c) { p[k] = { v: copy(c[k].v), b: p[k] ? p[k].b : copy(c[k].b) }; if (lleno[m]) delete lleno[m][k]; } anota(); texto(m); setSave('Guardando…', false); luego(m, 700); },
      async permitir(m){ const r = await fetch('api/modulos.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF': window.FORJA_CSRF }, body: JSON.stringify({ m, accion: 'permitir', acepto: true }) }); if (!r.ok) throw new Error(r.status); MOD[m].pedido = true; },
      salir(){ Q = {}; try { localStorage.removeItem(MQKEY); } catch (e) {} }
    };
  })();
