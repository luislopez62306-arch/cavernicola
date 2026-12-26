const L = require('./comun');
require('../fase3/ia_falsa').iniciar(Number(process.env.IA_PORT));
require('../fase1b/stripe-falso').arrancar();
for (const m of ['coste', 'ajustes', 'mediciones', 'coach_unido', 'diseno', 'experiencia', 'retencion', 'admin', 'operaciones', 'comercial']) if (L.fs.existsSync(__dirname + '/' + m + '.js')) require('./' + m);
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
