// Mide el generador anterior. Uso: node medir-app.js /ruta/a/un/checkout/de/20543e8
// Mide el generador anterior de la app (extraído de la plantilla) en todas sus combinaciones
const fs=require('fs'),R=process.argv[2].replace(/\/?$/,'/');
const t=fs.readFileSync(R+'tools/forja.tpl.html','utf8');
const seg=require(R+'tools/seguridad.js')(require(R+'tools/seguridad.json'));
const M=require(R+'tools/motor.js')(require(R+'tools/ejercicios.json'));
let src=t.slice(t.indexOf('  const POOL = {'),t.indexOf('  // En la app con cuentas la molestia es un dato de salud'));
// instrumenta el recorte: guarda lo planificado antes de slice y el presupuesto
src=src.replace('const main = ex.slice(0, lim + 1);','const main = ex.slice(0, lim + 1); REG.push({di,plan:ex.reduce((a,x)=>a+x.series,0),deja:ex.length-main.length,serDeja:ex.slice(lim+1).reduce((a,x)=>a+x.series,0),bud:Object.assign({},bud),real:ex.reduce((o,x)=>{o[x.m]=(o[x.m]||0)+x.series;return o;},{})});');
let REG=[];
const gen=new Function('SEGURIDAD','REG','const $=()=>null;'+src+';return {localRoutine,SPLITS};')(seg,{push:x=>REG.push(x)});
const c={total:0,conCorte:0,seriesCortadas:0,finFuera:0,tecAuto:0,rutinasTec:0,presuPerdido:0,rutPresuPerdido:0,sin2:0,largas:0,maxMin:0,equipoSolo:0,maxMus:0};
let peor=null;const EQ={mancuernas:['mancuernas'],casa:[]};
for(const dias of [3,4,5,6])for(const nivel of ['principiante','intermedio','avanzado'])for(const meta of ['masa','bajar','classic','mens'])for(const prio of ['pecho','espalda','hombro','cuadriceps','femoral','brazos']){
 REG.length=0;const r=gen.localRoutine({dias,nivel,meta,prio,les:'ninguna',weak:[prio]});c.total++;
 const corte=REG.reduce((a,x)=>a+x.serDeja,0);if(corte){c.conCorte++;c.seriesCortadas+=corte;}
 const perd=REG.reduce((a,x)=>a+Object.keys(x.bud).reduce((b,m)=>b+Math.max(0,x.bud[m]-(x.real[m]||0)),0),0);if(perd){c.rutPresuPerdido++;c.presuPerdido+=perd;}
 const f=r.dias.filter(d=>/FST-7/.test(d.finisher)).length;if(f)c.finFuera++;c.maxFin=Math.max(c.maxFin||0,f*7);
 const tec=r.dias.reduce((a,d)=>a+d.ejercicios.filter(x=>x.tech).length,0);if(tec)c.rutinasTec++;
 const v=M.volumen(r.dias.flatMap(d=>d.ejercicios.map(x=>({nombre:x.nombre,musculo:x.musculo,n:x.series}))));
 v.forEach(x=>{if(x.directas>c.maxMus){c.maxMus=x.directas;peor=[dias,nivel,meta,prio,x.label,x.directas].join(' ');}});
 r.dias.forEach(d=>{const n=d.ejercicios.reduce((a,x)=>a+x.series,0),m=15+Math.round(n*3.2)+(/FST/.test(d.finisher)?8:0);c.maxMin=Math.max(c.maxMin,m);});
 if(r.dias.some(d=>{const n=d.ejercicios.reduce((a,x)=>a+x.series,0);return 15+n*3.2>90;}))c.largas++;
 // equilibrio: serie de hombro posterior y relación tirón/empuje
 const dir=k=>(v.find(x=>x.k===k)||{directas:0}).directas;
 if(dir('dorsal')<dir('pecho')*0.7){c.desequilibrio=(c.desequilibrio||0)+1;}
 const post=r.dias.flatMap(d=>d.ejercicios).filter(x=>/posterior/.test(x.musculo)).length;if(!post)c.sinPosterior=(c.sinPosterior||0)+1;
 const glu=dir('gluteo');if(glu>20)c.gluteoAlto=(c.gluteoAlto||0)+1;
 const ids=r.dias.map(d=>d.ejercicios.map(x=>M.ejercicio(x.nombre)));
 if(r.dias.some(d=>d.ejercicios.some(x=>M.ejercicio(x.alternativa).conocido===false)))c.altDesconocida=(c.altDesconocida||0)+1;
}
console.log('Generador de la app:',c,'\n  mayor volumen directo:',peor);
const casos={'solo mancuernas':['mancuernas'],'mancuernas y barra':['mancuernas','barra'],'solo peso corporal':[],'poleas y mancuernas':['polea','mancuernas']};
for(const [n,eq] of Object.entries(casos)){let tot=0,mal=0,altMal=0,rut=0,k=0;
 for(const dias of [3,4,5,6])for(const nivel of ['principiante','intermedio','avanzado'])for(const prio of ['pecho','espalda','hombro','cuadriceps','femoral','brazos']){const r=gen.localRoutine({dias,nivel,meta:'masa',prio,les:'ninguna',weak:[]});k++;let m0=mal;
  r.dias.forEach(d=>d.ejercicios.forEach(x=>{if(M.disponible(x.nombre,eq))return;const us=d.ejercicios.map(y=>y.nombre),o=M.sustituto(x.nombre,x.musculo,eq,us);if(o){x.alternativa=M.sustituto(x.nombre,x.musculo,eq,us.concat(o))||x.nombre;x.nombre=o;}}));
  r.dias.forEach(d=>d.ejercicios.forEach(x=>{tot++;if(!M.disponible(x.nombre,eq))mal++;if(!M.disponible(x.alternativa,eq))altMal++;}));if(mal>m0)rut++;}
 console.log(n+':',mal+'/'+tot,'ejercicios imposibles en',rut+'/'+k,'rutinas; alternativas imposibles',altMal);}
const plan=require(R+'tools/plan-data.json'),v=M.volumen(plan.dias.flatMap(d=>d.ex.map(x=>({nombre:x[0],musculo:x[1],n:x[2]}))));
console.log('Plan original, directas por semana:',v.map(x=>x.label+' '+x.directas+'(+'+x.indirectas+')').join(', '));
