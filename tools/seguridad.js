// Regla única sobre dolor: ningún texto puede invitar a entrenar tolerándolo (fuente: tools/seguridad.json).
function crearSeguridad(CFG){
  const REGLA = CFG.regla_dolor, PATRONES = CFG.patrones_tolerancia.map(p => new RegExp(p, 'iu'));
  const inseguro = t => PATRONES.some(r => r.test(t));
  /** Cambia cada frase que tolera dolor por la regla (una sola vez). El resto no se toca. */
  function texto(t){
    if (typeof t !== 'string' || !inseguro(t)) return t;
    let puesta = false; const out = [];
    for (const frase of t.split(/(?<=[.!?])\s+/u)) { if (!inseguro(frase)) out.push(frase); else if (!puesta) { out.push(REGLA); puesta = true; } }
    return out.join(' ');
  }
  const todo = v => typeof v === 'string' ? texto(v) : Array.isArray(v) ? v.map(todo) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, todo(x)])) : v;
  const sinFinisher = (les, musculo) => (CFG.zonas_sin_finisher[les] || []).includes(musculo);
  return { REGLA, texto, todo, sinFinisher };
}
if (typeof module !== 'undefined' && module.exports) module.exports = crearSeguridad;
