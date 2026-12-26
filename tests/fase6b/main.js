const L = require('../fase4/comun');
require('../fase3/ia_falsa').iniciar(Number(process.env.IA_PORT));
require('../fase1b/stripe-falso').arrancar();
for (const m of ['servidor', 'app']) require('./' + m);
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
