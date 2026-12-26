// Servidor que imita la Messages API en local. El SDK de PHP real le habla; no sale nada a internet ni cuesta dinero.
const http = require('http');
const pedidos = []; let cola = []; let base = null; let servidor = null;
const RUTINA = { nombre: 'Rutina ficticia de la IA', resumen: 'Resumen', dias: [{ nombre: 'Día 1', ejercicios: [{ nombre: 'Sentadilla libre profunda', musculo: 'Cuádriceps', series: 3, reps: '8', rir: '2', tempo: '3-1-1', descanso: '2 min', tecnica: 'Controla la bajada', alternativa: 'Prensa' }], finisher: '' }], notas: [] };
const mensaje = (r, modelo) => ({ id: 'msg_ficticio', type: 'message', role: 'assistant', model: modelo,
  content: [{ type: 'text', text: r.texto ?? JSON.stringify(r.datos ?? base ?? RUTINA) }], stop_reason: r.stop || 'end_turn', stop_sequence: null,
  usage: Object.assign({ input_tokens: r.entrada ?? 100, output_tokens: r.salida ?? 200 }, r.usage || {}) });
function iniciar(puerto) {
  servidor = http.createServer((req, res) => {
    const trozos = []; req.on('data', d => trozos.push(d));
    req.on('end', async () => {
      let body = {}; try { body = JSON.parse(Buffer.concat(trozos).toString() || '{}'); } catch (e) {}
      pedidos.push({ url: req.url, headers: req.headers, body });
      const r = cola.shift() || {};
      if (r.espera) await new Promise(x => setTimeout(x, r.espera));
      if (res.writableEnded || res.destroyed) return;
      const out = r.status ? { type: 'error', error: { type: r.tipo || 'api_error', message: 'fallo ficticio' } } : mensaje(r, body.model);
      res.writeHead(r.status || 200, { 'content-type': 'application/json', 'retry-after': '0' }); res.end(JSON.stringify(out));
    });
  });
  servidor.listen(puerto, '127.0.0.1'); servidor.unref();
}
module.exports = { iniciar, pedidos, RUTINA,
  encolar: (...r) => cola.push(...r), porDefecto: d => { base = d; }, limpiar: () => { pedidos.length = 0; cola = []; base = null; } };
