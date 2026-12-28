// Otelden rota hesabı: küçük örneklerde olası bütün sıralarla karşılaştırır. Kullanım: node kontrol/gezi.mjs
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
globalThis.window={};
new Function(read('gezi.js'))();
const {order,plan,total,setWalks,real}=window.hotelTrip;
const errors=[], check=(ok,text)=>{if(!ok)errors.push(text)};
let seed=7;
const random=()=>(seed=seed*48271%2147483647)/2147483647;
const point=()=>({lat:41.88+random()*.05,lng:12.45+random()*.07});
const shuffles=list=>list.length<2?[list]:list.flatMap((item,i)=>shuffles([...list.slice(0,i),...list.slice(i+1)]).map(rest=>[item,...rest]));
let worst=1;
for(let round=0;round<60;round++){
  const hotel=point(), start=round%2?point():hotel, stops=Array.from({length:7},point);
  const best=Math.min(...shuffles(stops).map(path=>total([start,...path,hotel]))), found=order(start,stops,hotel);
  check(found.length===7&&new Set(found).size===7,'durak kayboldu');
  worst=Math.max(worst,total([start,...found,hotel])/best);
}
check(worst<1.02,'rota en kısasından %'+((worst-1)*100).toFixed(1)+' uzun');
const rome=JSON.parse(read('guides.json')).ITA.maps[0].groups.flatMap(group=>group[2]).map(([name,lat,lng])=>({name,lat,lng}));
const hotel={lat:41.9008,lng:12.4936};
let slow=0;
for(let days=1;days<=5;days++)for(const stops of [[],rome.slice(0,1),rome.slice(0,3),rome.slice(0,6),rome]){
  const began=performance.now(), out=plan(hotel,stops,days);
  slow=Math.max(slow,performance.now()-began);
  check(out.length===Math.max(1,Math.min(days,stops.length)),days+' gün, '+stops.length+' durak: gün sayısı yanlış');
  check(new Set(out.flat()).size===stops.length&&out.flat().length===stops.length,'durak eksik veya yinelenmiş');
  check(!stops.length||out.every(day=>day.length),'boş gün var');
  if(process.argv.includes('--yaz')&&stops.length>5)console.log(days+' gün:',out.map(day=>day.length+' durak '+total([hotel,...day,hotel]).toFixed(1)+' km').join(' | '));
}
// Mesafe dosyasındaki sıra: (0,1) (0,2) … (1,2) …; -1 ölçülemeyen çift.
const four=[0,1,2,3].map(point);
setWalks(four,[1,2,3,12,13,-1].map(n=>n*100));
check(real(four[0],four[3])===3&&real(four[2],four[1])===12&&real(four[1],four[3])===13&&real(four[2],four[3])===undefined&&real(four[1],four[1])===0&&real(point(),four[1])===undefined,'yürüyüş mesafesi yanlış çiftten okunuyor');
setWalks(four,[1,2]);
check(real(four[0],four[1])===undefined,'eksik mesafe dosyası kullanıldı');
const measured=JSON.parse(read('yuru/ITA.json')).Roma.m;
setWalks(rome,measured);
for(let days=1;days<=5;days++){const out=plan(hotel,rome,days);check(new Set(out.flat()).size===rome.length,'gerçek mesafelerle durak kayboldu')}
if(errors.length){console.error([...new Set(errors)].join('\n'));process.exit(1)}
console.log('Otelden rota tamam: en kötü sapma %'+((worst-1)*100).toFixed(2)+', en uzun hesap '+Math.round(slow)+' ms');
