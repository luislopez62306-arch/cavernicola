<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$u = current_user();
$p = plan_data();
$dia1 = $p['dias'][0];
$nEj = array_sum(array_map(fn($d) => count($d['ejercicios']), $p['dias']));
$nSeries = array_sum(array_map(fn($d) => array_sum(array_column($d['ejercicios'], 'series')), $p['dias']));
page_start('Hipertrofia con método', $u, ['#como' => 'Cómo funciona', '#funciones' => 'Funciones', '#metodo' => 'Método', '#objetivos' => 'Objetivos', '#precios' => 'Precios']);
?>
<main>
<div class="hero-bg">
  <div class="wrap hero">
    <div>
      <div class="eyebrow">Hipertrofia con método · 6 semanas</div>
      <h1 style="margin-top:14px">Seis semanas.<span>Cada serie cuenta.</span></h1>
      <p class="lead">Rutinas con técnica de élite, registro de cada serie y progresión semana a semana. Genera tu plan según tus días, tu nivel, tu músculo prioritario y tus lesiones.</p>
      <div class="cta">
        <?php if ($u): ?>
          <a class="btn gold" href="app.php">Ir a mi plan</a>
        <?php else: ?>
          <a class="btn gold" href="registro.php">Crear cuenta gratis</a>
          <a class="btn ghost" href="entrar.php">Ya tengo cuenta</a>
        <?php endif; ?>
      </div>
    </div>
    <div class="panel sheet" aria-label="Ejemplo de un día de entrenamiento">
      <div class="sheet-top">
        <div><div class="eyebrow">Día 1 · semana 3</div><h3 style="margin-top:8px"><?= e($dia1['titulo']) ?></h3></div>
        <span class="chip gold">PRIORIDAD</span>
      </div>
      <div class="sheet-rows">
        <?php foreach (array_slice($dia1['ejercicios'], 0, 4) as $i => $x): ?>
          <div class="sheet-row">
            <div><b><?= e($x['nombre']) ?></b><small><?= (int)$x['series'] ?> × <?= e($x['reps']) ?> · RIR <?= e($x['rir']) ?> · <?= e($x['tempo']) ?></small></div>
            <div class="boxes" aria-hidden="true">
              <?php for ($k = 0; $k < (int)$x['series']; $k++): ?><i class="<?= $i === 0 || ($i === 1 && $k < 2) ? 'on' : '' ?>"></i><?php endfor; ?>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
      <p class="small mut">Marca cada serie y anota el peso. La app te recuerda lo que levantaste la semana anterior.</p>
    </div>
  </div>
</div>

<div class="wrap strip" aria-label="El plan en cifras">
  <div><b>6</b><span>Semanas</span></div>
  <div><b><?= $nEj ?></b><span>Ejercicios</span></div>
  <div><b><?= $nSeries ?></b><span>Series por semana</span></div>
  <div><b>2×</b><span>Frecuencia por músculo</span></div>
</div>

<section id="como">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Cómo funciona</div><h2>Tres pasos, sin vueltas</h2></div></div>
    <div class="steps">
      <div class="step"><div class="n">1</div><h3>Crea tu cuenta</h3><p>Con tu correo y una contraseña. Es gratis y tu progreso queda guardado.</p></div>
      <div class="step"><div class="n">2</div><h3>Entrena y registra</h3><p>Elige la semana y el día. Anota kg y reps y marca cada serie al terminarla.</p></div>
      <div class="step"><div class="n">3</div><h3>Supera la semana anterior</h3><p>Ves tu volumen y tus días completados. Cuando llegas al tope del rango, subes el peso.</p></div>
    </div>
  </div>
</section>

<section id="funciones">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Funciones</div><h2>Todo lo que necesitas para crecer</h2></div></div>
    <div class="features">
      <div class="feature"><h3>Plan semana a semana</h3><p>Fases de adaptación, acumulación, progresión, sobrecarga, pico y descarga. En la descarga, las series bajan solas a la mitad.</p></div>
      <div class="feature"><h3>Registro de cada serie</h3><p>Kilos y repeticiones por serie, con tu marca anterior a la vista para saber qué superar.</p></div>
      <div class="feature"><h3>Progreso visible</h3><p>Kilos movidos por semana y días completados, guardados en tu cuenta y disponibles en cualquier dispositivo.</p></div>
      <div class="feature"><h3>Generador de rutinas</h3><p>Elige días, nivel, músculo prioritario y lesión. Cada ejercicio trae técnica, tempo, RIR, descanso y alternativa.</p></div>
      <div class="feature"><h3>Coach IA</h3><p>Una rutina diseñada a tu medida por inteligencia artificial, siguiendo las reglas del método.</p></div>
      <div class="feature"><h3>Peso y medidas</h3><p>Registra tu peso y tus medidas cada semana y mira la curva de tu cambio.</p></div>
      <div class="feature"><h3>Calorías y macros</h3><p>Calcula cuántas calorías, proteína, carbohidratos y grasas necesitas según tu objetivo.</p></div>
      <div class="feature"><h3>Técnicas de intensidad</h3><p>Drop set, rest-pause, superseries, negativas y explosivas, explicadas en cada ejercicio.</p></div>
      <div class="feature"><h3>Adaptado a lesiones</h3><p>Si te molesta la rodilla, el hombro o la zona lumbar, el plan cambia los ejercicios que cargan esa zona.</p></div>
    </div>
  </div>
</section>

<section id="metodo">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Método</div><h2>Las reglas detrás de cada rutina</h2></div><p>Cuatro ideas que se repiten en todos los planes de la app.</p></div>
    <div class="metodo">
      <div><div class="k">RIR</div><h3>Reps en reserva</h3><p>Cuántas repeticiones te quedaban antes del fallo. Casi siempre entrenas entre 1 y 2.</p></div>
      <div><div class="k">3-1-1</div><h3>Tempo</h3><p>Tres segundos bajando, uno de pausa con el músculo estirado y uno subiendo con fuerza.</p></div>
      <div><div class="k">+5%</div><h3>Doble progresión</h3><p>Cuando completas todas las series en el tope del rango, subes 2,5–5 % de peso.</p></div>
      <div><div class="k">7×</div><h3>Finisher FST-7</h3><p>Siete series con 30–45 s de descanso en el músculo prioritario, desde la semana 2.</p></div>
    </div>
  </div>
</section>

<section id="objetivos">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Objetivos</div><h2>Un plan para tu físico</h2></div><p>Responde un cuestionario corto y el generador ajusta el plan.</p></div>
    <div class="goals">
      <div class="goal"><b>01</b><h3>Ganar masa</h3><p>Volumen alto y progresión de cargas para crecer.</p></div>
      <div class="goal"><b>02</b><h3>Bajar de peso</h3><p>Fuerza para conservar músculo más trabajo metabólico.</p></div>
      <div class="goal"><b>03</b><h3>Classic Physique</h3><p>Hombros, espalda y piernas con cintura corta y simetría.</p></div>
      <div class="goal"><b>04</b><h3>Men's Physique</h3><p>Énfasis en parte alta: hombro, espalda, pecho y brazos.</p></div>
    </div>
  </div>
</section>

<section id="faq">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Preguntas</div><h2>Lo que suelen preguntar</h2></div></div>
    <div class="faq">
      <details><summary>¿Necesito pagar para empezar?</summary><p>No. La cuenta gratis incluye el plan de 6 semanas, el registro de series y varias rutinas generadas al mes.</p></details>
      <details><summary>¿Mis datos están protegidos?</summary><p>Tu contraseña se guarda cifrada (no se puede leer) y solo tú ves tu progreso al entrar con tu cuenta.</p></details>
      <details><summary>¿Qué cambia cada semana?</summary><p>Las repeticiones, las series y el RIR avanzan; en las semanas 4 y 5 aparecen variantes, series extra y ejercicios añadidos; la semana 6 es de descarga.</p></details>
      <details><summary>¿Sirve si tengo una lesión?</summary><p>El generador cambia los ejercicios que cargan la zona molesta. No sustituye a un profesional de la salud.</p></details>
    </div>
  </div>
</section>

<section id="precios">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Precios</div><h2>Empieza gratis</h2></div></div>
    <div class="pricing">
      <div class="panel price">
        <h3>Gratis</h3><div class="amt">$0</div>
        <ul><li>Plan de 6 semanas con registro de series</li><li>Progreso guardado en tu cuenta</li><li><?= (int)cfg('free_monthly_routines', 3) ?> rutinas generadas al mes</li></ul>
        <a class="btn" href="registro.php">Crear cuenta</a>
      </div>
      <div class="panel price pro">
        <h3>Pro</h3><div class="amt">Próximamente</div>
        <ul><li>Todo lo del plan gratis</li><li>Rutinas generadas sin límite</li><li>Coach IA</li></ul>
        <a class="btn gold" href="registro.php">Empieza gratis</a>
      </div>
    </div>
  </div>
</section>

<div class="band">
  <div class="wrap">
    <h2>Tu semana 1 empieza hoy</h2>
    <a class="btn" href="<?= $u ? 'app.php' : 'registro.php' ?>"><?= $u ? 'Ir a mi plan' : 'Crear cuenta gratis' ?></a>
  </div>
</div>
</main>
<?php page_end();
