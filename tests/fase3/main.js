const L = require('../fase1b/lib');
require('./ia_falsa').iniciar(Number(process.env.IA_PORT));
for (const m of ['historial', 'consentimiento', 'conflictos', 'consumo', 'coach', 'app']) if (L.fs.existsSync(__dirname + '/' + m + '.js')) require('./' + m);
L.correr().then(async f => { if (global.navegador) await global.navegador.close(); process.exit(f ? 1 : 0); });
