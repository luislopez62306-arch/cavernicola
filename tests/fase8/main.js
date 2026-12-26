const fs = require('fs'), L = require('../fase4/comun');
require('../fase3/ia_falsa').iniciar(Number(process.env.IA_PORT));
require('../fase1b/stripe-falso').arrancar();
fs.readdirSync(__dirname).filter(f => /^(servidor|app)-.*\.js$/.test(f)).sort().forEach(f => require('./' + f));
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
