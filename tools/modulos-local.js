  // ---------- módulos en las versiones sin servidor propio: navegador (localStorage) o cuenta de Claude (documentos por mes) ----------
  const MODB = (() => {
    const K = m => 'forja-mod-' + m, leer = m => { try { return JSON.parse(localStorage.getItem(K(m)) || 'null') || {}; } catch (e) { return {}; } };
    const D = {}, tiempo = {};   // artefacto: meses que existen y meses ya leídos
    const mesDe = (m, k) => modFecha(m, k).slice(0, 7), nube = () => store.kind === 'db', ruta = (m, mes) => store.base + '/mod-' + m + (mes ? '-' + mes : '');
    const doc = async (m, mes) => { const s = await store.db.doc(ruta(m, mes)).get(); return s.exists ? JSON.parse(s.data().json) : null; };
    const trozo = (m, mes) => Object.keys(MOD[m].R).filter(k => mesDe(m, k) === mes).reduce((o, k) => { o[k] = MOD[m].R[k]; return o; }, {});
    const pon = (m, mes, datos) => store.db.doc(ruta(m, mes)).set({ json: JSON.stringify(datos), updatedAt: Date.now() });
    const base = m => pon(m, '', { si: MOD[m].si ? 1 : 0, meses: D[m].meses, r: trozo(m, '') });
    async function meses(m, desde){ for (const mes of D[m].meses) if (mes >= desde && !D[m].leidos.has(mes)) { Object.assign(MOD[m].R, (await doc(m, mes)) || {}); D[m].leidos.add(mes); } }
    async function sube(m){
      const x = MOD[m], ms = [...D[m].sucios]; D[m].sucios.clear();
      try { for (const mes of ms.filter(Boolean)) { await meses(m, mes); if (!D[m].meses.includes(mes)) { D[m].meses.push(mes); D[m].meses.sort(); ms.push(''); } D[m].leidos.add(mes); await pon(m, mes, trozo(m, mes)); } if (ms.includes('')) await base(m); x.aviso = ''; setSave('Guardado en tu cuenta', true); }
      catch (e) { ms.forEach(z => D[m].sucios.add(z)); x.aviso = 'No se pudo guardar en tu cuenta. Se reintentará con el próximo cambio.'; setSave('No se pudo guardar en tu cuenta', false); }
    }
    return {
      donde: () => nube() ? 'Se guardan en tu cuenta de Claude, dentro de esta página.' : 'Se guardan solo en este navegador.',
      async cargar(m){
        const x = MOD[m];
        if (!nube()) { const d = leer(m); x.si = !!d.si; x.R = d.si ? d.r || {} : {}; x.desde = ''; return; }
        const d = (await doc(m, '')) || {}; D[m] = { meses: d.meses || [], leidos: new Set(), sucios: new Set() }; x.si = !!d.si; x.R = {}; if (!x.si) return;
        x.R = d.r || {}; x.desde = m === 'nutri' ? NUT.masDias(hoyISO(), -62) : '2000-01-01'; await meses(m, x.desde.slice(0, 7)); if (m === 'desc') x.desde = '';
      },
      atras: (m, f) => meses(m, f.slice(0, 7)),
      guardar(m, c){
        const x = MOD[m];
        if (!nube()) { try { localStorage.setItem(K(m), JSON.stringify({ si: 1, r: x.R })); x.aviso = ''; setSave('Guardado en este navegador', true); } catch (e) { x.aviso = 'No se pudo guardar: el almacenamiento del navegador está lleno o bloqueado.'; } return; }
        Object.keys(c).forEach(k => D[m].sucios.add(mesDe(m, k))); setSave('Guardando…', false); clearTimeout(tiempo[m]); tiempo[m] = setTimeout(() => sube(m), 600);
      },
      async permitir(m, si){ MOD[m].si = si; if (!nube()) { const d = leer(m); d.si = si ? 1 : 0; localStorage.setItem(K(m), JSON.stringify(d)); return; } const d = (await doc(m, '')) || { meses: [], r: {} }; d.si = si ? 1 : 0; await pon(m, '', d); },
      async borrar(m){ if (!nube()) { localStorage.removeItem(K(m)); return; } clearTimeout(tiempo[m]); const ms = D[m].meses; for (const mes of ms) await pon(m, mes, {}); await pon(m, '', { si: 0, meses: [], r: {} }); },
      todo(m){ return nube() ? null : leer(m); }, reponer(m, d){ if (!nube()) localStorage.setItem(K(m), JSON.stringify(d)); }
    };
  })();
