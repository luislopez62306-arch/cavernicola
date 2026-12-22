const L = require('../fase1b/lib');
require('./salud');
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
