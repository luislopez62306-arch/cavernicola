<?php
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/layout.php';
$u = current_user();
page_start('Hipertrofia con método', $u, ['#funciones' => 'Funciones', '#precios' => 'Precios']);
?>
<main>
<div class="wrap hero">
  <div>
    <div class="eyebrow">Entrenamiento de hipertrofia con método</div>
    <h1>Seis semanas.<span>Cada serie cuenta.</span></h1>
    <p class="lead">Rutinas con técnica de élite, registro de cada serie y progresión semana a semana. Genera tu plan según tus días, tu nivel, tu músculo prioritario y tus lesiones.</p>
    <div class="cta">
      <?php if ($u): ?>
        <a class="btn gold" href="app.php">Ir a mi plan</a>
      <?php else: ?>
        <a class="btn gold" href="registro.php">Crear cuenta gratis</a>
        <a class="btn" href="entrar.php">Ya tengo cuenta</a>
      <?php endif; ?>
    </div>
  </div>
  <div class="panel stat-card">
    <div class="eyebrow">Así se ve un día</div>
    <h3 style="font-size:26px">Día 1 · Pecho pesado</h3>
    <div class="rx"><span class="big">4 × 6–8</span><span>RIR 1–2</span><span>Tempo 3-1-1</span><span>3 min</span></div>
    <p class="ex-tec">Press inclinado con barra a 30°. Escápulas retraídas; baja la barra a la clavícula con los codos a ~60°.</p>
    <div class="kpis">
      <div class="kpi"><b>6</b><span>SEMANAS</span></div>
      <div class="kpi"><b>37</b><span>EJERCICIOS</span></div>
      <div class="kpi"><b>122</b><span>SERIES/SEM</span></div>
    </div>
  </div>
</div>

<section id="funciones">
  <div class="wrap">
    <div class="sec-head"><div><div class="eyebrow">Funciones</div><h2>Todo lo que necesitas para crecer</h2></div></div>
    <div class="features">
      <div class="panel feature"><h3>Plan semana a semana</h3><p>Seis semanas con fases de adaptación, acumulación, progresión, sobrecarga, pico y descarga. Las series se ajustan solas en la semana de descarga.</p></div>
      <div class="panel feature"><h3>Registro de cada serie</h3><p>Anota kg y reps. La app te muestra lo que levantaste la semana anterior para que siempre sepas qué superar.</p></div>
      <div class="panel feature"><h3>Progreso visible</h3><p>Kilos movidos por semana y días completados, guardados en tu cuenta y disponibles en cualquier dispositivo.</p></div>
      <div class="panel feature"><h3>Generador de rutinas</h3><p>Elige días, nivel, músculo prioritario y lesión. Cada ejercicio trae técnica, tempo, RIR, descanso y alternativa.</p></div>
      <div class="panel feature"><h3>Coach IA</h3><p>Una rutina diseñada a tu medida por inteligencia artificial, siguiendo las reglas del método.</p></div>
      <div class="panel feature"><h3>Adaptado a lesiones</h3><p>Si te molesta la rodilla, el hombro o la zona lumbar, el plan cambia los ejercicios que cargan esa zona.</p></div>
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
</main>
<?php page_end();
