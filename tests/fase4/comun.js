// Utilidades de la fase 4-5, encima de las de la 3. Datos ficticios.
const C = require('../fase3/comun'); const { fs, CFG } = C;
/** Como conConfig, pero admite listas y mapas (se escriben con json_decode). */
async function conAjustes(extra, fn) {
  const orig = fs.readFileSync(CFG, 'utf8');
  const php = v => `json_decode('${JSON.stringify(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', true)`;
  fs.writeFileSync(CFG, orig.replace('<?php return [', '<?php return [' + Object.entries(extra).map(([k, v]) => `'${k}'=>${php(v)},`).join('')));
  try { return await fn(); } finally { fs.writeFileSync(CFG, orig); }
}
module.exports = Object.assign({}, C, { conAjustes });
