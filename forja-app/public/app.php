<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$u = require_login();
$p = plan_data();
// Datos compactos del plan para el navegador
$plan = [
    'dias' => array_map(fn($d) => [
        'n' => $d['n'], 't' => $d['titulo'], 's' => $d['subtitulo'], 'dur' => $d['duracion'], 'p' => $d['prioridad'],
        'obj' => $d['objetivo'], 'wu' => $d['calentamiento'], 'k' => $d['claves'], 'fin' => $d['finisher'], 'fr' => $d['frase'],
        'ex' => array_map(fn($x) => [$x['nombre'], $x['musculo'], $x['series'], $x['reps'], $x['rir'], $x['tempo'], $x['descanso'], $x['tecnica'], $x['alternativa']], $d['ejercicios']),
    ], $p['dias']),
    'sem' => array_map(fn($w) => [$w['semana'], $w['fase'], $w['detalle'], $w['intensidad']], $p['progresion']),
];
page_start('Mi plan', $u, ['#plan' => 'Plan', '#progreso' => 'Progreso', '#perfil' => 'Cuestionario', '#herramientas' => 'Herramientas', '#tecnicas' => 'Técnicas']);
?>
<main id="main">
<div class="hero-bg"><div class="wrap hero" id="inicio">
  <div>
    <div class="eyebrow">Hola, <?= e($u['nombre']) ?></div>
    <h1 style="margin-top:12px">Seis semanas.<span>Cada serie cuenta.</span></h1>
    <p class="lead">Elige la semana y el día, anota kg y reps de cada serie y márcala como hecha. Tu progreso se guarda en tu cuenta.</p>
    <div class="cta"><a class="btn gold" href="#plan">Entrenar hoy</a><a class="btn" href="generador.php">Generar una rutina</a></div>
  </div>
  <div class="panel stat-card" aria-live="polite">
    <div class="ring-row">
      <div class="ring">
        <svg width="112" height="112" viewBox="0 0 112 112" role="img" id="ringSvg" aria-label="Progreso de la semana">
          <circle cx="56" cy="56" r="48" fill="none" stroke="var(--surface-2)" stroke-width="10"></circle>
          <circle id="ringArc" cx="56" cy="56" r="48" fill="none" stroke="var(--gold)" stroke-width="10" stroke-linecap="round" stroke-dasharray="0 302" transform="rotate(-90 56 56)"></circle>
        </svg>
        <div class="v"><b id="ringPct" class="num">0%</b><small id="ringWk">SEMANA 1</small></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;min-width:0">
        <div class="eyebrow" id="heroPhase"></div>
        <div style="font-size:15px;color:#D6D4CE" id="heroPhaseTxt"></div>
      </div>
    </div>
    <div class="kpis">
      <div class="kpi"><b class="num" id="kSets">0</b><span>SERIES HECHAS</span></div>
      <div class="kpi"><b class="num" id="kVol">0</b><span>KG MOVIDOS</span></div>
      <div class="kpi"><b class="num" id="kDays">0/6</b><span>DÍAS LISTOS</span></div>
    </div>
    <div class="save-state" id="saveState"><i></i><span>Cargando tu progreso…</span></div>
  </div>
</div></div>

<section id="plan">
  <div class="wrap">
    <div class="sec-head">
      <div><div class="eyebrow">Plan semanal</div><h2>Entrena semana a semana</h2></div>
      <p class="mut">El campo de kg te muestra lo que levantaste en esa serie la semana anterior.</p>
    </div>
    <div class="panel next" id="nextUp" aria-live="polite"></div>
    <div class="toolrow"><button type="button" class="btn" id="btnPrint">Exportar o imprimir PDF</button><button type="button" class="btn" id="btnLock" aria-pressed="false">Pantalla de bloqueo: apagada</button><span class="mut small">Con la pantalla de bloqueo activada, el descanso aparece en el reproductor de tu teléfono: ⏮ suma 30 s, ⏭ marca la siguiente serie y ⏸ salta el descanso. Los kilos y reps se anotan dentro de la app.</span></div>
    <div class="weeks" id="weeks" role="group" aria-label="Semana"></div>
    <div class="panel phase" id="phase"></div>
    <div class="days" id="days" role="group" aria-label="Día"></div>
    <div class="session">
      <div><div class="panel session-head" id="sessHead"></div><div class="exlist" id="exList"></div></div>
      <aside class="panel side" id="side"></aside>
    </div>
  </div>
</section>

<section id="progreso">
  <div class="wrap">
    <div class="sec-head">
      <div><div class="eyebrow">Progreso</div><h2>Tu curva de 6 semanas</h2></div>
      <p class="mut">Kilos totales movidos por semana (peso × reps de las series marcadas) y qué días completaste.</p>
    </div>
    <div class="prog">
      <div class="panel chart"><div class="eyebrow" style="margin-bottom:12px">Volumen semanal (kg)</div><div id="chart"></div></div>
      <div class="panel heat">
        <div class="eyebrow" style="margin-bottom:12px">Días completados</div>
        <div class="heat-grid" id="heat"></div>
        <div class="legend"><span><i style="background:var(--gold)"></i>Completo</span><span><i style="background:#6B5413"></i>En curso</span><span><i style="background:var(--surface-2)"></i>Pendiente</span></div>
      </div>
    </div>
  </div>
</section>
<section id="herramientas">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Herramientas</div><h2>Mide, calcula y ajusta</h2></div><p class="mut">Registra tu peso y tus medidas, calcula tus calorías y tus macros, y estima tu 1RM con los discos de cada lado.</p></div>
    <div class="tabs" id="toolTabs" role="tablist" aria-label="Herramientas"></div>
    <div class="panel tool" id="toolBody"></div>
  </div>
</section>

<section id="perfil">
  <div class="wrap">
    <div class="sec-head">
      <div><div class="eyebrow">03 · Cuestionario</div><h2>Descubre tu perfil</h2></div>
      <p class="mut">Seis preguntas. Calculamos tu nivel, tu estrategia y tus puntos a mejorar, y armamos tu rutina.</p>
    </div>
    <div class="panel quiz" id="quiz" aria-live="polite"></div>
  </div>
</section>

<section id="generador">
  <div class="wrap">
    <div class="sec-head">
      <div><div class="eyebrow">04 · Generador</div><h2>Crea una rutina nueva</h2></div>
      <p class="mut">Elige días, nivel, músculo prioritario y lesiones. Cada ejercicio sale con músculo, series, RIR, tempo, descanso, técnica y alternativa.</p>
    </div>
    <div class="gen">
      <form class="panel" id="genForm">
        <div class="field"><span id="lblDias">Días por semana</span><div class="seg" role="group" aria-labelledby="lblDias" data-k="dias"><button type="button" data-v="3">3</button><button type="button" data-v="4">4</button><button type="button" data-v="5">5</button><button type="button" data-v="6">6</button></div></div>
        <div class="field"><span id="lblNivel">Nivel</span><div class="seg" role="group" aria-labelledby="lblNivel" data-k="nivel"><button type="button" data-v="principiante">Principiante</button><button type="button" data-v="intermedio">Intermedio</button><button type="button" data-v="avanzado">Avanzado</button></div></div>
        <div class="field"><label for="gMeta">Objetivo</label><select id="gMeta"><option value="masa">Ganar masa</option><option value="bajar">Bajar de peso</option><option value="classic">Classic Physique</option><option value="mens">Men's Physique</option></select></div>
        <div class="field"><label for="gPrio">Músculo prioritario</label>
          <select id="gPrio"><option value="pecho">Pecho</option><option value="espalda">Espalda</option><option value="hombro">Hombros</option><option value="cuadriceps">Cuádriceps</option><option value="femoral">Femoral y glúteo</option><option value="brazos">Brazos</option></select></div>
        <div class="field"><label for="gLes">Lesión o molestia</label>
          <select id="gLes"><option value="ninguna">Ninguna</option><option value="rodilla">Rodilla</option><option value="hombro">Hombro</option><option value="lumbar">Zona lumbar</option></select></div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn gold" type="submit" id="genLocal">Generar rutina</button>
          <button class="btn" type="button" id="genAI" hidden>Pedir al coach IA</button>
          <div class="status" id="genStatus" role="status"></div>
        </div>
      </form>
      <div class="gen-out" id="genOut"></div>
    </div>
  </div>
</section>

<section id="tecnicas">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Técnicas de intensidad</div><h2>Cómo usar cada una</h2></div><p class="mut">Elige una técnica en cualquier ejercicio desde "Ajustar". Úsalas con medida: una o dos por sesión, en el último ejercicio de cada músculo.</p></div>
    <div class="techs" id="techList"></div>
  </div>
</section>

<section id="tips">
  <div class="wrap">
    <div class="sec-head">
      <div><div class="eyebrow">06 · Tips del coach</div><h2>Detalles que construyen físico</h2></div>
    </div>
    <div class="tips">
      <div class="tip-day"><div class="eyebrow" id="tipCat">Consejo del día</div><p id="tipTxt"></p><button class="btn" type="button" id="tipNext">Otro consejo</button></div>
      <div class="tip-list" id="tipList"></div>
    </div>
  </div>
</section>
</main>
<div class="rest" id="restBar" hidden role="timer"><span>DESCANSO</span><b id="restT">0:00</b><button type="button" class="link" id="restAdd">+30 s</button><button type="button" class="link" id="restSkip">Saltar</button></div>
<script id="plan-data" type="application/json"><?= str_replace('<', '<', json_encode($plan, JSON_UNESCAPED_UNICODE)) ?></script>
<script>window.FORJA_CSRF = <?= json_encode(csrf_token()) ?>;</script>
<script src="assets/app.js?v=7"></script>
<?php page_end();
