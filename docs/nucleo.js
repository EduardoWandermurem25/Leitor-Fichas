/* Núcleo: validações, consenso entre leituras e tratamento de imagem. Funciona no navegador (window.Nucleo) e no Node (testes). */
(function (root) {
'use strict';
let historico = () => [];
const CAMPOS = ["nome", "cpf", "nascimento", "email"], ROT = { nome: "Nome", cpf: "CPF", nascimento: "Nascimento", email: "E-mail" }, OPCIONAIS = { email: true };
const FONTES = { gemini: "Gemini", google: "Google Vision", azure: "Azure Read", cmp: "Releitura do recorte", re: "Nova análise do recorte" };
const dig=s=>String(s||"").replace(/\D/g,"");
const fmtCpf=s=>{const d=dig(s);return d.length===11?d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,"$1.$2.$3-$4"):String(s||"").trim()};
function cpfOk(s){const d=dig(s);if(d.length!==11||/^(\d)\1+$/.test(d))return false;
 for(const n of [9,10]){let t=0;for(let i=0;i<n;i++)t+=+d[i]*(n+1-i);const r=(t*10)%11%10;if(r!==+d[n])return false}return true}
const CONF={"0":"68","1":"7","2":"7","3":"85","4":"9","5":"63","6":"058","7":"12","8":"0369","9":"48"};
function cpfSug(s,f,pos){const d=dig(s);if(!d||(!f&&cpfOk(d)))return [];const out=[],push=c=>{if(c.length===11&&c!==d&&cpfOk(c)&&!out.includes(c)){if(pos&&d.length===11){for(let i=0;i<11;i++)if(c[i]!==d[i]&&!pos.includes(i+1))return}out.push(c)}};
 if(d.length===11){for(let i=0;i<11;i++)for(const c of CONF[d[i]]||"")push(d.slice(0,i)+c+d.slice(i+1));for(let i=0;i<10;i++)push(d.slice(0,i)+d[i+1]+d[i]+d.slice(i+2))}
 else if(d.length===10){for(let i=0;i<=10;i++)for(let c=0;c<10;c++)push(d.slice(0,i)+c+d.slice(i))}
 else if(d.length===12){for(let i=0;i<12;i++)push(d.slice(0,i)+d.slice(i+1))}
 return out.slice(0,4).map(fmtCpf)}
const UF={0:"RS",1:"DF, GO, MS, MT ou TO",2:"AC, AM, AP, PA, RO ou RR",3:"CE, MA ou PI",4:"AL, PB, PE ou RN",5:"BA ou SE",6:"MG",7:"ES ou RJ",8:"SP",9:"PR ou SC"};
function regiao(s){const d=dig(s);return d.length===11?"9º dígito: CPF emitido em "+UF[d[8]]+" (indício, não prova)":""}
function idadeEstranha(s){const m=String(s).match(/^(\d\d)\/(\d\d)\/(\d{4})$/);if(!m||!dataOk(s))return false;const a=(Date.now()-new Date(+m[3],+m[2]-1,+m[1]))/31557600000;return a<16||a>75}
function sim(a,b){a=norm(a);b=norm(b);if(!a||!b)return 0;return 1-lev(a,b)/Math.max(a.length,b.length)}
const MES={jan:1,fev:2,mar:3,abr:4,mai:5,jun:6,jul:7,ago:8,set:9,out:10,nov:11,dez:12};
function ano2(y){y=String(y);if(y.length!==2)return y;const n=new Date().getFullYear(),a=2000+ +y;return String(a<=n-14?a:1900+ +y)}
function fmtData(s){const o=String(s||"").trim();const t=o.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\bde\b/g," ").replace(/[a-z]{3,}/g,w=>MES[w.slice(0,3)]||w);
 let m=t.match(/^\s*(\d{1,2})\D+(\d{1,2})\D+(\d{4}|\d{2})\s*$/);
 if(!m){const d=dig(t);m=d.length===8?d.match(/(\d\d)(\d\d)(\d{4})/):d.length===6?d.match(/(\d\d)(\d\d)(\d\d)/):null}
 if(!m)return o;return m[1].padStart(2,"0")+"/"+m[2].padStart(2,"0")+"/"+ano2(m[3])}
function trocaDM(s){const m=String(s).match(/^(\d\d)\/(\d\d)\/(\d{4})$/);if(!m||+m[2]<=12||+m[1]>12)return null;const c=m[2]+"/"+m[1]+"/"+m[3];return dataOk(c)?c:null}
function titulo(n){const P=["da","de","do","das","dos","e"];return String(n||"").trim().replace(/\s+/g," ").toLowerCase().split(" ").map((w,i)=>i&&P.includes(w)?w:w.replace(/(^|[-'’])(\p{L})/gu,(m,a,c)=>a+c.toUpperCase())).join(" ")}
function lev(a,b){const d=[];for(let i=0;i<=a.length;i++)d[i]=[i];for(let j=1;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
function corrigir(n){const K=new Map();historico().forEach(r=>String(r.nome||"").split(" ").forEach(w=>{if(w.length>=4)K.set(norm(w),w)}));
 return String(n).split(" ").map(w=>{const k=norm(w);if(w.length<5||K.has(k))return w;let best=null,bd=9;K.forEach((v,kk)=>{if(Math.abs(kk.length-k.length)>2)return;const dd=lev(k,kk);if(dd<bd){bd=dd;best=v}});return best&&bd<=(w.length>=8?2:1)?best:w}).join(" ")}
function dataOk(s){const m=String(s).match(/^(\d\d)\/(\d\d)\/(\d{4})$/);if(!m)return false;const d=new Date(+m[3],+m[2]-1,+m[1]);
 return d.getDate()==+m[1]&&d.getMonth()==+m[2]-1&&m[3]>=1920&&d<=new Date()}
const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim();
const EMAIL_RE = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const DOMINIOS = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'live.com', 'msn.com', 'uol.com.br', 'bol.com.br', 'terra.com.br', 'ig.com.br', 'globo.com', 'protonmail.com', 'outlook.com.br', 'hotmail.com.br'];
function limparEmail(v) { // aceita escrita manuscrita "joao @ gmail . com" e ignora texto extra colado (ex.: assinatura)
  let t = String(v == null ? '' : v).trim().toLowerCase().replace(/[\u2018\u2019\u201c\u201d]/g, '').replace(/\s*@\s*/g, '@').replace(/\s*\.\s*/g, '.');
  const toks = t.split(/\s+/).filter(Boolean), com = toks.filter(x => x.includes('@'));
  const limpa = x => x.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
  if (!toks.length) return { email: '', extra: false };
  if (!com.length) return { email: limpa(toks.join('')), extra: false };
  return { email: limpa(com[0]), extra: toks.length > 1 };
}
function emailOk(e) { e = String(e || ''); const at = e.lastIndexOf('@'); return e.length <= 254 && at >= 1 && at <= 64 && !/\.\./.test(e) && EMAIL_RE.test(e); }
function sugerirEmail(e) { // só sugestão: nunca é aplicada sozinha
  const i = String(e || '').lastIndexOf('@'); if (i < 1) return null; const d = e.slice(i + 1); if (DOMINIOS.includes(d) || d.length < 6) return null;
  let best = null, bd = 3; DOMINIOS.forEach(x => { const dd = lev(d, x); if (dd < bd && Math.abs(d.length - x.length) <= 2) { bd = dd; best = x; } });
  return best ? e.slice(0, i + 1) + best : null;
}
const NV={nome:v=>norm(v),cpf:v=>dig(v),nascimento:v=>fmtData(v),email:v=>limparEmail(v).email};
const FK={nome:v=>titulo(v),cpf:v=>fmtCpf(v),nascimento:v=>fmtData(v),email:v=>limparEmail(v).email};
const validoK=(k,v)=>k==="cpf"?cpfOk(v):k==="nascimento"?dataOk(v):k==="email"?emailOk(v):(/^\S{2,}(\s+\S+)+$/.test(String(v||"").trim())&&!/\d/.test(v));
const mask=(k,v)=>{if(k!=="cpf")return v||"";const d=dig(v);return d.length===11?"***."+d.slice(3,6)+"."+d.slice(6,9)+"-**":"(incompleto)"};
const cn=x=>typeof x==="number"&&x>=0&&x<=1?x:null;
const avgC=a=>a.length?a.reduce((s,x)=>s+(x.c==null?.5:x.c),0)/a.length:0;
const cpfSim=(x,y)=>{const a=dig(x),b=dig(y);if(a.length!==11||b.length!==11)return 0;let n=0;for(let i=0;i<11;i++)if(a[i]===b[i])n++;return n/11};
function cpfHip(r){return r.ev&&r.ev.cpf&&r.ev.cpf.length&&dig(r.cpf).length===11?cpfSug(r.cpf,true,r.ev.cpf):[]}
function leit(s,o,k){const vazio=o[k]==null||String(o[k]).trim()==="",ileg=(o.ilegivel||[]).includes(k)||(vazio&&!OPCIONAIS[k]);
 return{s,m:s,modelo:o.modelo||'',v:o[k]==null?"":String(o[k]).trim(),c:o.confianca&&typeof o.confianca==="object"?cn(o.confianca[k]):null,ileg,
  dub:k==="cpf"&&Array.isArray(o.digitos_duvidosos)?o.digitos_duvidosos.map(Number).filter(n=>n>=1&&n<=11):[],
  alt:k==="nome"?(Array.isArray(o.alternativas_nome)?o.alternativas_nome:[]):k==="cpf"?(Array.isArray(o.alternativas_cpf)?o.alternativas_cpf:[]):k==="email"?(Array.isArray(o.alternativas_email)?o.alternativas_email:[]):[],
  amb:k==="nascimento"&&!!o.data_ambigua,raw:k==="nascimento"?String(o.nascimento_original||""):"",extra:k==="email"&&!vazio&&limparEmail(o[k]).extra,opc:[]}}
function alinhar(A,B){const sc=(a,b)=>{const c=sim(a.nome,b.nome)*.6+cpfSim(a.cpf,b.cpf)*.4,ya=+a.linha_y,yb=+b.linha_y;return isFinite(ya)&&isFinite(yb)?c*.7+Math.max(0,1-Math.abs(ya-yb)/60)*.3:c};
 const used=new Set(),out=[];
 A.forEach(a=>{const v=B.map((b,j)=>used.has(j)?-1:sc(a,b)),o=v.map((x,j)=>j).sort((x,y)=>v[y]-v[x]),bi=o[0],b1=bi==null?-1:v[bi],b2=o.length>1?v[o[1]]:-1;
  if(bi!=null&&b1>=.5&&(b2<0||b1-b2>=.1)){used.add(bi);out.push({a,b:B[bi],j:bi})}else out.push({a,b:null})});
 B.forEach((b,j)=>{if(!used.has(j))out.push({a:null,b})});return out}
function leitCmp(o,k,s,m){const amb=Array.isArray(o.ambiguos)?o.ambiguos.filter(x=>x&&typeof x==="object"):[],v=o.valor==null?"":String(o.valor).trim();
 return{s,m:m||s,v,c:cn(o.confianca),ileg:!!o.ilegivel||(v===""&&!OPCIONAIS[k]),dub:k==="cpf"?amb.map(x=>+x.pos).filter(n=>n>=1&&n<=11):[],alt:[],amb:false,raw:"",opc:k==="cpf"?amb:[]}}
function consolidar(r){r.alt={};r.ev={cpf:[]};
 for(const k of CAMPOS){const L=r.src[k]||(r.src[k]=[]),opt=!!OPCIONAIS[k],n=L.length,ok=L.filter(x=>!x.ileg),G={};
  ok.forEach(x=>{const kk=NV[k](x.v);(G[kk]=G[kk]||[]).push(x)});
  const gr=Object.values(G).sort((a,b)=>b.length-a.length||avgC(b)-avgC(a)),top=gr[0]||[];
  const motores=new Set(top.map(x=>x.m||x.s)).size,pick=top.slice().sort((a,b)=>(b.c==null?.5:b.c)-(a.c==null?.5:a.c))[0],hum=r.res[k];
  if(!hum)r[k]=pick?FK[k](pick.v):"";
  const v=r[k]||"",mot=[],ileg=L.filter(x=>x.ileg),amb=L.some(x=>x.amb||x.dub.length);
  const strict=top.length>0&&(k!=="nome"||new Set(top.map(x=>String(x.v).toLowerCase().replace(/\s+/g," ").trim())).size===1);
  const dois=k==="nascimento"&&L.some(x=>/\d{1,2}\D+\d{1,2}\D+\d{2}\s*$/.test(x.raw||""));
  if(k==="cpf"){const ds=ok.map(x=>dig(x.v)).filter(d=>d.length===11),pos=new Set(L.flatMap(x=>x.dub));for(let i=0;i<11;i++)if(new Set(ds.map(d=>d[i])).size>1)pos.add(i+1);L.forEach(x=>(x.opc||[]).forEach(o=>pos.add(+o.pos)));r.ev.cpf=[...pos].filter(p=>p>=1&&p<=11).sort((a,b)=>a-b)}
  let sc=!ok.length?0:n>=3?(top.length===n?70:top.length>=2?45:15):n===2?(top.length===2?55:15):20;
  sc+=Math.round(avgC(top)*15);
  const val=opt?(!v||validoK(k,v)):(!!v&&validoK(k,v));sc+=val?(k==="nome"?10:15):-40;
  const estr=k==="nascimento"&&val&&idadeEstranha(v),borr=r.nit!=null&&r.nit<25;
  if(estr){sc-=10;mot.push("Idade fora do comum: confira o ano.")}
  if(ileg.length){sc-=35;mot.push(ileg.map(x=>FONTES[x.s]).join(", ")+" marcou ilegível.")}
  if(borr){sc-=15;mot.push("Imagem possivelmente borrada.")}
  if(dois){sc-=10;mot.push("Ano escrito com 2 dígitos foi interpretado (19XX/20XX).")}
  if(amb)mot.push(k==="nascimento"?"Data marcada como ambígua.":"Dígitos marcados como duvidosos"+(k==="cpf"?" (posições "+r.ev.cpf.join(", ")+")":"")+".");
  if(gr.length>1)mot.push("Leituras divergentes: "+gr.map(g=>g.map(x=>FONTES[x.s]).join(" + ")+" leu “"+FK[k](g[0].v)+"”").join(" | ")+".");
  else if(top.length&&!strict)mot.push("Diferença de acentos ou maiúsculas entre as leituras.");
  if(motores<2)mot.push("Só um mecanismo de leitura concordante ("+n+" leitura(s) no total): confira com a ficha.");
  if(!val&&v)mot.push(k==="cpf"?"CPF inválido (tamanho ou dígitos verificadores).":k==="nascimento"?"Data inexistente ou fora do padrão DD/MM/AAAA.":k==="email"?"E-mail inválido (use o formato nome@provedor.com).":"Nome incompleto.");
  if(!v&&!opt)mot.push("Sem leitura utilizável.");
  const extra=k==="email"&&L.some(x=>x.extra);if(extra){sc-=10;mot.push("Havia texto junto ao e-mail (assinatura?). Ele foi ignorado: confira.")}
  const sg=k==="email"&&val&&v?sugerirEmail(v):null;if(sg){sc-=5;mot.push("Domínio parecido com um provedor comum: confira se não é erro de escrita.")}
  if(opt&&!v&&!n)mot.push("E-mail não lido nesta ficha.");
  sc=Math.max(0,Math.min(100,sc));
  const verde=motores>=2&&top.length===n&&strict&&!ileg.length&&!amb&&!dois&&!estr&&!borr&&!extra&&!sg&&sc>=80;
  let niv=opt?(!val?"r":(!n&&!hum)?"g":verde?"g":"y"):((!val||!ok.length||sc<35)?"r":verde?"g":"y");
  const auto=niv;
  if(niv==="y"&&!mot.length)mot.push("Pontuação "+sc+" (verde exige 80 ou mais): confira com a ficha.");
  if(hum){niv=hum==="ilegivel"?(opt?"g":"r"):!val?"r":"g";mot.unshift(hum==="ilegivel"?"Marcado como ilegível por uma pessoa.":"Conferido por uma pessoa ("+hum+").")}
  r.st[k]={nivel:niv,score:sc,motivos:mot,humano:!!hum,auto};
  const alt=[],add=(x,why)=>{x=FK[k](x||"");if(x&&x!==v&&!alt.some(a=>a.v===x)&&(k!=="cpf"||cpfOk(x))&&(k!=="nascimento"||dataOk(x))&&(k!=="email"||emailOk(x)))alt.push({v:x,why})};
  gr.slice(1).forEach(g=>add(g[0].v,g.map(x=>FONTES[x.s]).join(" + ")));
  L.forEach(x=>(x.alt||[]).forEach(a=>{if(a)add(String(a),"alternativa de "+FONTES[x.s])}));
  if(k==="cpf"&&dig(v).length===11)L.forEach(x=>(x.opc||[]).forEach(o=>{const p=+o.pos;(o.opcoes||[]).forEach(ch=>{if(/^\d$/.test(String(ch))&&p>=1&&p<=11){const d=dig(v);add(d.slice(0,p-1)+ch+d.slice(p),"dígito "+p+" ambíguo na imagem")}})}));
  if(k==="nascimento"&&v){const m=v.match(/^(\d\d)\/(\d\d)\/(\d{4})$/);if(m&&+m[1]<=12&&+m[2]<=12&&m[1]!==m[2]&&(amb||gr.length>1))add(m[2]+"/"+m[1]+"/"+m[3],"dia e mês trocados (use só se a ficha estiver em mês/dia)");const t=trocaDM(v);if(t)add(t,"dia e mês parecem trocados")}
  if(sg)add(sg,"domínio parecido com um provedor comum (não aplicado)");
  if(k==="nome"&&v){const hs=corrigir(v);if(hs!==v)add(hs,"sugestão do histórico (não aplicada)")}
  r.alt[k]=alt.slice(0,6)}
 if(!r.orig){r.orig={nome:r.nome,cpf:r.cpf,nascimento:r.nascimento,email:r.email||""};r.nv0={};CAMPOS.forEach(k=>r.nv0[k]=r.st[k].auto)}}
function enh(img,mode){const W=img.width,H=img.height,D=img.data,sw=Math.max(16,Math.round(W/12)),sh=Math.max(16,Math.round(H/12));
 const gs=new Float32Array(sw*sh),cnt=new Float32Array(sw*sh);
 for(let y=0;y<H;y++){const sy=Math.min(sh-1,(y*sh/H)|0);for(let x=0;x<W;x++){const sx=Math.min(sw-1,(x*sw/W)|0),o=(y*W+x)*4;gs[sy*sw+sx]+=D[o]*.299+D[o+1]*.587+D[o+2]*.114;cnt[sy*sw+sx]++}}
 for(let i=0;i<gs.length;i++)gs[i]=cnt[i]?gs[i]/cnt[i]:255;
 const flt=(a,r,mx)=>{const o=new Float32Array(a.length);for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){let m=0,s=0,n=0;for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const yy=y+dy,xx=x+dx;if(yy>=0&&yy<sh&&xx>=0&&xx<sw){const v=a[yy*sw+xx];if(v>m)m=v;s+=v;n++}}o[y*sw+x]=mx?m:s/n}return o};
 const bg=flt(flt(gs,2,true),2,false);
 for(let y=0;y<H;y++){const fy=Math.min(sh-1.001,Math.max(0,y*sh/H-.5)),y0=fy|0,ty=fy-y0;for(let x=0;x<W;x++){const fx=Math.min(sw-1.001,Math.max(0,x*sw/W-.5)),x0=fx|0,tx=fx-x0;
  const b=Math.max(60,(bg[y0*sw+x0]*(1-tx)+bg[y0*sw+x0+1]*tx)*(1-ty)+(bg[(y0+1)*sw+x0]*(1-tx)+bg[(y0+1)*sw+x0+1]*tx)*ty),k=255/b,o=(y*W+x)*4;
  if(mode==="bw"||mode==="gray"){const g=(D[o]*.299+D[o+1]*.587+D[o+2]*.114)*k,t=Math.max(0,Math.min(1,(g-110)/95))*255;D[o]=D[o+1]=D[o+2]=t}
  else for(let c=0;c<3;c++)D[o+c]=Math.max(0,Math.min(1,(D[o+c]*k-50)/185))*255}}
 if(mode==="bw")adapt(img);else sharpen(img,.7)}
function adapt(img){const W=img.width,H=img.height,D=img.data,I=new Float64Array((W+1)*(H+1));
 for(let y=0;y<H;y++){let r=0;for(let x=0;x<W;x++){r+=D[(y*W+x)*4];I[(y+1)*(W+1)+x+1]=I[y*(W+1)+x+1]+r}}
 const s=Math.max(12,(W/16)|0)>>1;
 for(let y=0;y<H;y++){const y0=Math.max(0,y-s),y1=Math.min(H-1,y+s);for(let x=0;x<W;x++){const x0=Math.max(0,x-s),x1=Math.min(W-1,x+s),n=(x1-x0+1)*(y1-y0+1),sum=I[(y1+1)*(W+1)+x1+1]-I[y0*(W+1)+x1+1]-I[(y1+1)*(W+1)+x0]+I[y0*(W+1)+x0],o=(y*W+x)*4,v=D[o]*n<sum*.86?0:255;D[o]=D[o+1]=D[o+2]=v}}}
function sharpen(img,amt){const W=img.width,H=img.height,D=img.data,C=new Uint8ClampedArray(D);
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const o=(y*W+x)*4;for(let c=0;c<3;c++){const i=o+c,bl=(C[i-4]+C[i+4]+C[i-W*4]+C[i+W*4]+C[i])/5;D[i]=C[i]+amt*(C[i]-bl)*2}}}
function nitidez(img){const W=img.width,H=img.height,D=img.data,st=Math.max(1,(W/900)|0),gr=i=>D[i]*.299+D[i+1]*.587+D[i+2]*.114;let n=0,s=0,s2=0;
 for(let y=st;y<H-st;y+=st)for(let x=st;x<W-st;x+=st){const o=(y*W+x)*4,l=4*gr(o)-gr(o-4*st)-gr(o+4*st)-gr(o-W*4*st)-gr(o+W*4*st);n++;s+=l;s2+=l*l}
 return n?s2/n-(s/n)*(s/n):0}
function warp(s,p,mode){const dd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);let W=Math.max(dd(p[0],p[1]),dd(p[3],p[2])),H=Math.max(dd(p[0],p[3]),dd(p[1],p[2]));const kk=Math.min(1,2200/Math.max(W,H));W=Math.max(50,Math.round(W*kk));H=Math.max(50,Math.round(H*kk));
 const[x0,y0]=p[0],[x1,y1]=p[1],[x2,y2]=p[2],[x3,y3]=p[3],dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;let a,b,d,e,g=0,h=0;
 if(Math.abs(dx3)<1e-6&&Math.abs(dy3)<1e-6){a=x1-x0;b=x3-x0;d=y1-y0;e=y3-y0}
 else{const den=dx1*dy2-dx2*dy1;g=(dx3*dy2-dx2*dy3)/den;h=(dx1*dy3-dx3*dy1)/den;a=x1-x0+g*x1;b=x3-x0+h*x3;d=y1-y0+g*y1;e=y3-y0+h*y3}
 const sw=s.width,sh=s.height,S=s.getContext("2d").getImageData(0,0,sw,sh).data,out=new ImageData(W,H),O=out.data;
 for(let j=0;j<H;j++){const v=(j+.5)/H;for(let i=0;i<W;i++){const u=(i+.5)/W,z=g*u+h*v+1,X=(a*u+b*v+x0)/z-.5,Y=(d*u+e*v+y0)/z-.5,xi=Math.floor(X),yi=Math.floor(Y),fx=X-xi,fy=Y-yi,o=(j*W+i)*4;
  if(xi<0||yi<0||xi>=sw-1||yi>=sh-1){O[o]=O[o+1]=O[o+2]=255;O[o+3]=255;continue}
  const i0=(yi*sw+xi)*4,i1=i0+4,i2=i0+sw*4,i3=i2+4;
  for(let c=0;c<3;c++)O[o+c]=S[i0+c]*(1-fx)*(1-fy)+S[i1+c]*fx*(1-fy)+S[i2+c]*(1-fx)*fy+S[i3+c]*fx*fy;O[o+3]=255}}
 out.nit=nitidez(out);if(mode!=="org")enh(out,mode);return out}
function caixaOk(b){if(!Array.isArray(b)||b.length!==4||b.some(v=>typeof v!=="number"||!isFinite(v)))return null;const[x0,y0,x1,y1]=b.map(v=>Math.max(0,Math.min(1000,v)));if(x1-x0<15||y1-y0<6)return null;return[x0,y0,x1,y1]}
async function recorte(bm,b,pad,bw){const W=bm.width,H=bm.height,px=(b[2]-b[0])/1000*W*pad+W*.012,py=(b[3]-b[1])/1000*H*pad+H*.008;
 const x0=Math.max(0,b[0]/1000*W-px),y0=Math.max(0,b[1]/1000*H-py),x1=Math.min(W,b[2]/1000*W+px),y1=Math.min(H,b[3]/1000*H+py),w=x1-x0,h=y1-y0,k=Math.min(3,1400/Math.max(w,1));
 const c=document.createElement("canvas");c.width=Math.max(20,Math.round(w*k));c.height=Math.max(20,Math.round(h*k));const x=c.getContext("2d");x.imageSmoothingQuality="high";x.drawImage(bm,x0,y0,w,h,0,0,c.width,c.height);
 if(bw){const im=x.getImageData(0,0,c.width,c.height);enh(im,"gray");x.putImageData(im,0,0)}
 return new Promise(r=>c.toBlob(r,"image/jpeg",.92))}
const api = { emailOk, limparEmail, sugerirEmail, DOMINIOS, OPCIONAIS, CAMPOS, CONF, FK, FONTES, MES, NV, ROT, UF, adapt, alinhar, ano2, avgC, caixaOk, cn, consolidar, corrigir, cpfHip, cpfOk, cpfSim, cpfSug, dataOk, dig, enh, fmtCpf, fmtData, idadeEstranha, leit, leitCmp, lev, mask, nitidez, norm, recorte, regiao, sharpen, sim, titulo, trocaDM, validoK, warp };
api.setHistorico = f => { historico = f; };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Nucleo = api;
})(typeof window !== 'undefined' ? window : globalThis);
