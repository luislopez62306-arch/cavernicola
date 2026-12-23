<?php function cfg($a,$b=null){return $b;} 
$R=$argv[1].'/forja-app/src/'; require $R.'texto_seguro.php'; require $R.'generador.php';
$c=['total'=>0,'conFST'=>0,'cortes'=>0]; $dif=0;
$src=file($R.'generador.php'); 
foreach([3,4,5,6] as $d) foreach(['principiante','intermedio','avanzado'] as $n) foreach(array_keys(PRIO_LABEL) as $p){
 $r=generar_rutina_reglas(['dias'=>$d,'nivel'=>$n,'prio'=>$p,'les'=>'ninguna']); $c['total']++;
 foreach($r['dias'] as $x) if(str_contains($x['finisher'],'FST')){ $c['conFST']++; break; }
 $abs=0; foreach($r['dias'] as $x) foreach($x['ejercicios'] as $e) if($e['musculo']==='Abdomen') $abs++; $c['conAbdomen']=($c['conAbdomen']??0)+($abs?1:0);
}
echo 'Generador del servidor: ',json_encode($c),"\n";
