// T. El probador de servicios reales, ensayado contra el Stripe falso y dobles: aquí NO se llama a ningún servicio real.
const L = require('./lib'); const { fs, test, assert, sql, cli, correos, vaciarCorreo, APP, CFG } = L;
const S = require('./stripe-falso');
const probar = (...a) => cli([APP + '/bin/probar-servicios.php', ...a]);
const conConfig = async (extra, fn) => { const antes = fs.readFileSync(CFG, 'utf8'); try { fs.writeFileSync(CFG, antes.replace(/\];\s*$/, ', ' + extra + '];\n')); await fn(); } finally { fs.writeFileSync(CFG, antes); } };
const EVENTOS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed', 'charge.refunded', 'charge.dispute.created', 'charge.dispute.closed'];
const hook = eventos => { S.webhooks = [{ url: L.B + 'stripe-webhook.php', enabled_events: eventos }]; };

test('T1 sin credenciales se informa OMITIDO y no se llama a nada', async () => {
  S.limpiar(); await conConfig("'stripe_secret'=>'', 'anthropic_api_key'=>''", async () => {
    for (const s of [['stripe'], ['ia', '--confirmo-coste']]) { const r = await probar(...s); assert(r.code === 2 && /OMITIDO/.test(r.out), s + ': ' + r.code + ' ' + r.out); }
  }); assert(S.log.length === 0);
});
test('T2 con una clave real de cobro se niega a probar', async () => {
  S.limpiar(); await conConfig("'stripe_secret'=>'sk_live_ficticia'", async () => { const r = await probar('stripe'); assert(r.code === 1 && /sk_test/.test(r.out), r.out); }); assert(S.log.length === 0, 'llamó con clave live');
});
test('T3 Stripe en modo prueba: precio, avisos y sesión de prueba que se cierra', async () => {
  S.limpiar(); hook(EVENTOS); const r = await probar('stripe'); assert(r.code === 0, r.out);
  const s = Object.values(S.sesiones); assert(s.length === 1 && s[0].status === 'expired', 'sesiones: ' + JSON.stringify(s)); assert(!/sk_test_ficticia|whsec_prueba/.test(r.out), 'imprimió secretos');
});
test('T4 si faltan eventos en el webhook lo dice', async () => {
  S.limpiar(); hook(['checkout.session.completed']); const r = await probar('stripe'); assert(r.code === 1 && r.out.includes('charge.dispute.created'), r.out);
});
test('T5 el correo de prueba exige destinatario y sale por el transporte configurado', async () => {
  let r = await probar('correo'); assert(r.code !== 0, r.out); vaciarCorreo();
  r = await probar('correo', 'destino@ejemplo.test'); assert(r.code === 0 && correos().includes('destino@ejemplo.test') && /bandeja/.test(r.out), r.out);
});
test('T6 la IA cuesta dinero: sin --confirmo-coste no se llama; con un doble de la librería se valida la respuesta', async () => {
  const auto = APP + '/vendor/autoload.php', antes = fs.readFileSync(auto, 'utf8'), marca = APP + '/var/llamada-ia';
  fs.writeFileSync(auto, `<?php namespace Anthropic { class Client { public $messages; public $beta; function __construct(...$a) { $this->messages = new class { function create(...$a) { file_put_contents('${marca}', '1'); return (object)['stopReason' => 'end_turn', 'usage' => (object)['inputTokens' => 1, 'outputTokens' => 1], 'content' => [(object)['type' => 'text', 'text' => json_encode(['nombre' => 'x', 'resumen' => 'x', 'dias' => [['nombre' => 'a', 'ejercicios' => [['nombre' => 'Sentadilla libre profunda', 'series' => 3, 'reps' => '6–8', 'rir' => '2', 'descanso' => '2 min']], 'finisher' => '']], 'notas' => []])]]]; } }; $this->beta = (object)['messages' => $this->messages]; } } } namespace GuzzleHttp { class Client { function __construct(...$a) {} } }`);
  try {
    let r = await probar('ia'); assert(r.code !== 0 && !fs.existsSync(marca) && /confirmo-coste/.test(r.out), r.out);
    r = await probar('ia', '--confirmo-coste'); assert(r.code === 0 && fs.existsSync(marca) && !r.out.includes('clave-ficticia'), r.out);
  } finally { fs.writeFileSync(auto, antes); }
});
