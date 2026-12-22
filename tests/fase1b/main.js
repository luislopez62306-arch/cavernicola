const L = require('./lib'); const fs = require('fs');
for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && !['lib.js', 'main.js', 'stripe-falso.js'].includes(f)).sort()) require('./' + f);
(async () => { const mock = require('./stripe-falso'); await mock.arrancar(); const n = await L.correr(); if (global.navegador) await global.navegador.close(); mock.parar(); process.exit(n ? 1 : 0); })();
