// El generador de la app (JS) y el del servidor (PHP) deben dar exactamente la misma rutina.
const { execFileSync } = require('child_process'), path = require('path'), R = path.join(__dirname, '../../');
const cat = require(R + 'tools/ejercicios.json'), reglas = require(R + 'tools/reglas.json'), G = require(R + 'tools/generador.js')(cat, reglas), P = require('./perfiles.js');
const orden = v => Array.isArray(v) ? v.map(orden) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, orden(v[k])])) : v;
const perfiles = P.rejilla(reglas).filter((_, i) => i % 3 === 0).concat(P.variados(reglas, cat, +process.env.N || 3000));
const php = execFileSync('php', ['-d', 'memory_limit=1G', path.join(__dirname, 'lote.php')], { input: JSON.stringify(perfiles), maxBuffer: 1 << 30 }).toString().trim().split('\n');
let mal = 0;
perfiles.forEach((p, i) => {
  const r = G.generar(p), a = JSON.stringify(orden([r, G.validar(r, p), G.reglasTexto(p)])), b = JSON.stringify(orden(JSON.parse(php[i])));
  if (a !== b) { if (mal++ < 3) { let k = 0; while (a[k] === b[k]) k++; console.log('FALLO', JSON.stringify(p), '\n  js ', a.slice(k - 80, k + 120), '\n  php', b.slice(k - 80, k + 120)); } }
});
console.log((mal ? 'FALLO ' : 'ok ') + 'paridad JS/PHP: ' + (perfiles.length - mal) + '/' + perfiles.length + ' perfiles iguales');
process.exit(mal ? 1 : 0);
