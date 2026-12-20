/* Editor de recorte: 4 cantos arrastáveis, detecção de bordas, prévia e modos de melhoria. Depende de nucleo.js. */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const { warp } = Nucleo;
const E = { src: null, pts: [], sc: 1, drag: -1, alvo: null };
function defPts(){const w=E.src.width,h=E.src.height,m=.06;E.pts=[[w*m,h*m],[w*(1-m),h*m],[w*(1-m),h*(1-m)],[w*m,h*(1-m)]]}
function rotE(){const s=E.src,c=document.createElement("canvas");c.width=s.height;c.height=s.width;const x=c.getContext("2d");x.translate(c.width,0);x.rotate(Math.PI/2);x.drawImage(s,0,0);E.src=c;defPts();drawE()}
function autoE(){const s=E.src,k=200/Math.max(s.width,s.height),w=Math.max(8,Math.round(s.width*k)),h=Math.max(8,Math.round(s.height*k));
 const c=document.createElement("canvas");c.width=w;c.height=h;const cx=c.getContext("2d");cx.drawImage(s,0,0,w,h);const d=cx.getImageData(0,0,w,h).data,g=new Uint8Array(w*h),Hs=new Array(256).fill(0),tot=w*h;
 for(let i=0;i<tot;i++){const v=(d[i*4]*.299+d[i*4+1]*.587+d[i*4+2]*.114)|0;g[i]=v;Hs[v]++}
 let sum=0;for(let i=0;i<256;i++)sum+=i*Hs[i];let sb=0,wb=0,mx=0,th=128;
 for(let t=0;t<256;t++){wb+=Hs[t];if(!wb)continue;const wf=tot-wb;if(!wf)break;sb+=t*Hs[t];const mb=sb/wb,mf=(sum-sb)/wf,v=wb*wf*(mb-mf)*(mb-mf);if(v>mx){mx=v;th=t}}
 const m=new Uint8Array(tot);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let dy=-1;dy<=1&&!v;dy++)for(let dx=-1;dx<=1;dx++){const yy=y+dy,xx=x+dx;if(yy>=0&&yy<h&&xx>=0&&xx<w&&g[yy*w+xx]>th){v=1;break}}m[y*w+x]=v}
 const lab=new Int32Array(tot),st=new Int32Array(tot);let best=0,bl=0,L=0;
 for(let i=0;i<tot;i++){if(lab[i]||!m[i])continue;L++;let sp=0,n=0;st[sp++]=i;lab[i]=L;while(sp){const p=st[--sp];n++;const x=p%w,y=(p/w)|0;
  if(x>0&&!lab[p-1]&&m[p-1]){lab[p-1]=L;st[sp++]=p-1}if(x<w-1&&!lab[p+1]&&m[p+1]){lab[p+1]=L;st[sp++]=p+1}
  if(y>0&&!lab[p-w]&&m[p-w]){lab[p-w]=L;st[sp++]=p-w}if(y<h-1&&!lab[p+w]&&m[p+w]){lab[p+w]=L;st[sp++]=p+w}}
  if(n>best){best=n;bl=L}}
 if(best<tot*.2||best>tot*.985){defPts();return false}
 let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;const P=[[0,0],[0,0],[0,0],[0,0]];
 for(let i=0;i<tot;i++)if(lab[i]===bl){const x=i%w,y=(i/w)|0,s1=x+y,s2=x-y;if(s1<a0){a0=s1;P[0]=[x,y]}if(s1>a1){a1=s1;P[2]=[x+1,y+1]}if(s2>b1){b1=s2;P[1]=[x+1,y]}if(s2<b0){b0=s2;P[3]=[x,y+1]}}
 E.pts=P.map(q=>[Math.max(0,Math.min(s.width,q[0]/k)),Math.max(0,Math.min(s.height,q[1]/k))]);return true}
function drawE(){E.prev=false;const cv=$("ec"),s=E.src,sc=Math.min((Math.min(700,innerWidth-60))/s.width,(innerHeight*.5)/s.height,1);E.sc=sc;cv.width=Math.round(s.width*sc);cv.height=Math.round(s.height*sc);
 const x=cv.getContext("2d");x.drawImage(s,0,0,cv.width,cv.height);const p=E.pts.map(q=>[q[0]*sc,q[1]*sc]);
 x.fillStyle="rgba(0,0,0,.4)";x.beginPath();x.rect(0,0,cv.width,cv.height);p.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath();x.fill("evenodd");
 x.strokeStyle="#3b82f6";x.lineWidth=2.5;x.beginPath();p.forEach((q,i)=>i?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath();x.stroke();
 p.forEach(q=>{x.beginPath();x.arc(q[0],q[1],13,0,7);x.fillStyle="rgba(59,130,246,.4)";x.fill();x.strokeStyle="#fff";x.lineWidth=2.5;x.stroke()})}
function prevE(){if(E.prev){E.prev=false;drawE();return}const s=E.src,k=Math.min(1,900/Math.max(s.width,s.height)),c=document.createElement("canvas");c.width=Math.round(s.width*k);c.height=Math.round(s.height*k);c.getContext("2d").drawImage(s,0,0,c.width,c.height);
 const out=warp(c,E.pts.map(p=>[p[0]*k,p[1]*k]),$("emode").value),cv=$("ec");cv.width=out.width;cv.height=out.height;cv.getContext("2d").putImageData(out,0,0);E.prev=true}
(function(){const cv=$("ec"),pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]};
 cv.addEventListener("pointerdown",e=>{if(E.prev)return;const[px,py]=pos(e);let b=-1,bd=48*48;E.pts.forEach((q,i)=>{const dx=q[0]*E.sc-px,dy=q[1]*E.sc-py,d=dx*dx+dy*dy;if(d<bd){bd=d;b=i}});E.drag=b;if(b>=0)cv.setPointerCapture(e.pointerId)});
 cv.addEventListener("pointermove",e=>{if(E.drag<0)return;const[px,py]=pos(e);E.pts[E.drag]=[Math.max(0,Math.min(E.src.width,px/E.sc)),Math.max(0,Math.min(E.src.height,py/E.sc))];drawE()});
 const up=()=>{E.drag=-1};cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",up)})();
async function carregarFonte(blob) {
  const bm = await createImageBitmap(blob), k = Math.min(1, 2600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas');
  c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); if (bm.close) bm.close(); return c;
}
async function processar(f, modo, pts, src) {
  const out = warp(src, pts, modo), c = document.createElement('canvas'); c.width = out.width; c.height = out.height; c.getContext('2d').putImageData(out, 0, 0);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
  if (f.proc) URL.revokeObjectURL(f.proc.url);
  f.proc = { blob, url: URL.createObjectURL(blob), modo }; f.nit = out.nit; f.src = src; f.pts = pts.map(p => p.slice()); f.lido = false;
  if (window.AppFotos.redesenhar) window.AppFotos.redesenhar();
}
async function auto(f) { // recorte e melhoria sem abrir o editor; devolve false se não achou a folha
  const src = await carregarFonte(f.blob); E.src = src; defPts(); const ok = autoE();
  if (!ok) return false; await processar(f, $('emode').value, E.pts.map(p => p.slice()), src); return true;
}
async function abrir(f) {
  E.alvo = f; E.src = f.src || await carregarFonte(f.blob);
  if (f.pts) E.pts = f.pts.map(p => p.slice()); else { defPts(); autoE(); }
  $('enote').textContent = 'Arraste os 4 cantos até as bordas da folha.'; $('ed').hidden = false; drawE();
}
$('erot').onclick = rotE;
$('eauto').onclick = () => { $('enote').textContent = autoE() ? 'Bordas detectadas. Confira e ajuste os cantos.' : 'Não consegui detectar as bordas; ajuste os cantos manualmente.'; drawE(); };
$('eprev').onclick = prevE;
$('emode').onchange = () => { if (E.prev) { E.prev = false; prevE(); } };
$('ecan').onclick = () => { $('ed').hidden = true; E.alvo = null; };
$('eok').onclick = async () => {
  const b = $('eok'); b.disabled = true; b.textContent = 'Processando…'; await new Promise(r => setTimeout(r, 30));
  try { await processar(E.alvo, $('emode').value, E.pts.map(p => p.slice()), E.src); $('ed').hidden = true; } catch (e) { $('enote').textContent = 'Não foi possível processar a imagem.'; }
  b.disabled = false; b.textContent = 'Usar foto';
};
window.Editor = { abrir, auto };
})();
