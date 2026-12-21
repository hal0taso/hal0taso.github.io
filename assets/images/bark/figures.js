// BARK の操作図。JavaScript 無効時と印刷時は記事中の SVG を使う。
(() => {
'use strict';
const posterior = document.getElementById('forest-posterior')?.closest('details');
if (posterior) {
  if (location.hash === '#forest-posterior') posterior.open = true;
  document.querySelector('a[href="#forest-posterior"]')?.addEventListener('click', () => {
    posterior.open = true;
  });
}
if (!window.ResizeObserver || !Element.prototype.attachShadow) return;

const css = `
:host{
  --ink:#151515; --muted:#494949; --blue:#0066df; --red:#c52425;
  --sky:#dcecff; --rose:#fde7e5; --rule:#bcbcbc;
  --math:"Times New Roman",Times,serif;
  display:block;color:var(--ink);text-align:left;background:white;
  font:16px/1.65 Arial,"Hiragino Sans","Yu Gothic",Meiryo,sans-serif;
  font-variant-numeric:tabular-nums;
}
*{box-sizing:border-box}
figure{margin:0;padding:14px 0 10px;border-block:1px solid #333}
svg{display:block;width:100%;height:auto;overflow:visible}
svg text{font-family:var(--math),"Hiragino Sans","Yu Gothic",sans-serif}
input{accent-color:var(--blue);margin:0}
input[type=range]{width:100%;min-width:1px;height:38px;cursor:pointer}
input[type=checkbox]{width:16px;height:16px;vertical-align:-3px;margin-right:5px}
button{font:inherit;font-size:14px;cursor:pointer}
button{min-height:40px;padding:.45em .8em;background:white;border:1px solid #999;color:var(--ink);border-radius:0}
button:hover,button:focus-visible{background:#f1f6fe}
button[aria-pressed=true]{color:#004eb3;border-color:var(--blue);background:#eef6ff}
button:focus-visible,input:focus-visible{outline:2px solid var(--blue);outline-offset:3px}
.tools,.legend,.densityhead{
  display:flex;align-items:center;gap:7px 15px;flex-wrap:wrap;font-size:14px
}
.tools{margin:14px 0;gap:8px}
.tools label{cursor:pointer;min-height:32px;display:inline-flex;align-items:center}
.densityhead{justify-content:space-between}
.densityhead strong{font-size:16px;font-weight:500}
.legend{line-height:1.45;gap:5px 15px}
.legend span{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.sw{display:inline-block;flex:none;width:18px}
.sw.solid{border-top:2px solid var(--blue)}
.note,.muted{font-size:14px;line-height:1.7;color:var(--muted)}
.readout{font-size:16px;font-weight:500;line-height:1.6}
.ranger{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:12px;margin:6px 0 12px;font-size:15px}
.ranger output{font:18px var(--math);text-align:center;min-width:2.5em;color:#004bac}
.trees{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
.tree{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 10px;text-align:center}
.tree strong,.tree svg{grid-column:1/-1;font-size:15px;font-weight:400}
.tree svg{width:100%;height:36px}
.tree>div{border:1px solid #333;line-height:1.5;padding:3px 0;font:17px/1.46 var(--math)}
.tree span{display:block}
.tree .reached{color:#0058c3;background:var(--sky);border-color:var(--blue)}
#partition{margin:14px 0 4px}
#probe-result,#kvector{font:18px/1.6 var(--math),"Hiragino Sans",sans-serif}
#probe-result{color:#0056b6}
.split{display:grid;grid-template-columns:1fr 1fr;gap:22px;align-items:center}
.split>div{min-width:0}
.kernel{position:relative;display:grid;grid-template-columns:repeat(6,1fr);text-align:center;align-items:center;font:18px/1 var(--math)}
.kernel::before,.kernel::after{content:"";position:absolute;width:6px;top:17%;bottom:0;border-block:1.5px solid}
.kernel::before{left:16.67%;border-left:1.5px solid}
.kernel::after{right:0;border-right:1.5px solid}
.kernel span{height:36px;line-height:36px;margin:0 4px}
.kernel .hilite{outline:1.5px solid var(--red);outline-offset:-2px;background:var(--rose);color:#ad1818}
#fig2:has(#k1[aria-pressed=true]) .kernel .hilite{outline-color:var(--blue);color:#0054b6;background:var(--sky)}
.calc{display:grid;gap:9px;font-size:15px}.calc .tools{margin:0}
.densityhead{margin:16px 0 6px;padding-top:14px;border-top:1px solid var(--rule)}
.sw.dash{border-top:2px dashed var(--red)}
.barlist{margin:18px 0 14px;display:grid;gap:12px}
.barrow{display:grid;grid-template-columns:55px 1fr 58px;gap:8px;align-items:center;font:17px var(--math)}
.barrow small{display:block;font:13px/1.4 Arial,"Hiragino Sans",sans-serif;white-space:nowrap}
.barrow>span:last-child{text-align:right}
.barrow.no{opacity:.5}.barrow.winner{font-weight:bold}
.bar{display:flex;height:27px;border-left:1px solid var(--ink)}
.bar>i,#fig5 .sw{background:var(--sky);box-shadow:inset 0 0 0 1px var(--blue)}
.bar>i+i,#fig5 .sw.warm{background:var(--rose);box-shadow:inset 0 0 0 1px var(--red)}
#fig5 .sw{height:13px}
@media(max-width:720px){
 .split{grid-template-columns:1fr;gap:13px}
 .tools{gap:6px}.tools button{padding:.45em .6em}
 .legend{gap:6px 11px}
 .tree>div{font-size:16px}.trees{gap:15px}.tree{column-gap:5px}
}
@media(max-width:360px){
 .tools button{padding:.45em .39em}
 .tree>div{font-size:15px}.trees{gap:8px}
 .legend{font-size:13px}
 .ranger{gap:6px}
}
`;
const figures = {
  partition: `<figure class="lab" id="fig1">

<div class="ranger"><label for="probe">入力 x</label><input type="range" min="0" max="4" value="3" step="1" id="probe"><output id="x-display" for="probe">3</output></div>
  <div class="trees nums">
   <div class="tree">
    <strong>木 1</strong>
    <svg aria-hidden="true" viewBox="0 0 100 22" preserveAspectRatio="none"><g fill="none" stroke="currentColor"><path vector-effect="non-scaling-stroke" d="M50 3L24 22"/><path vector-effect="non-scaling-stroke" d="M50 3L76 22"/><ellipse cx="50" cy="3" rx="2.5" ry="2.5" stroke="#151515" fill="white" vector-effect="non-scaling-stroke"/></g></svg>
    <div>x ≤ 2.5<span>a = 0.8</span></div>
    <div>x &gt; 2.5<span>b = 0.5</span></div>
   </div>
   <div class="tree">
    <strong>木 2</strong>
    <svg aria-hidden="true" viewBox="0 0 100 22" preserveAspectRatio="none"><g fill="none" stroke="currentColor"><path vector-effect="non-scaling-stroke" d="M50 3L24 22"/><path vector-effect="non-scaling-stroke" d="M50 3L76 22"/><ellipse cx="50" cy="3" rx="2.5" ry="2.5" stroke="#151515" fill="white" vector-effect="non-scaling-stroke"/></g></svg>
    <div>x ≤ 3.5<span>c = 0.2</span></div>
    <div>x &gt; 3.5<span>d = −0.5</span></div>
   </div>
  </div>

<svg role="img" class="plot" id="partition" aria-label="5通りの価格に対する2本の木の出力の和"></svg>
<div class="readout" id="probe-result" aria-live="polite"></div>
<div class="note" id="probe-note"></div>
</figure>`,
  kernel: `<figure class="lab" id="fig2">

  <div class="split">
   <div><div id="gram" class="kernel" aria-label="森Aの観測前の共分散行列"></div><div class="note" style="margin-top:8px">行・列は入力 x。枠は観測点との比較。</div></div>
   <div class="calc">
    <div class="tools" role="group" aria-label="比較する価格"><button id="k1" type="button" aria-pressed="false">900円（x = 1）</button><button id="k3" type="button" aria-pressed="true">1,100円（x = 3）</button></div>
    <div><div class="muted">0、2、4と同じ葉に入る割合</div><div class="readout" id="kvector"></div></div>
    <div id="gp-result" aria-live="polite"></div>
    <div id="gp-why" class="muted"></div>
   </div>
  </div>
  <div class="densityhead"><strong>観測後の f(x) の分布</strong><div class="legend"><span><i class="sw solid"></i>900円</span><span><i class="sw dash"></i>1,100円</span></div></div>
  <div><svg role="img" class="plot" id="density" aria-label="900円では平均0.95付近に集中し、1,100円では平均0.48を中心に幅広く分布する。"></svg></div>
  <div class="note" id="sd-caption"></div></figure>`,
  ucb: `<figure class="lab" id="fig5">

  <div class="ranger"><label for="kappa">探索の重み κ</label><input type="range" id="kappa" min="0" max="3" value="2" step=".05"><output id="kv" for="kappa">2.00</output></div>
  <div class="legend"><span><i class="sw"></i>予測平均</span><span><i class="sw warm"></i>探索項</span><span>右端の数値は合計</span></div>
  <div class="barlist" id="scores"></div>
  <div class="readout" id="decision" aria-live="polite"></div>
  <div class="tools">
   <label><input type="checkbox" id="include">試した価格も候補に含める</label>
   <label><input type="checkbox" id="limited">上限を1,000円にする（x ≤ 2）</label>
  </div></figure>`
};

const panels = Object.entries(figures).map(([name, html]) => ({
  image: document.querySelector('.prose figure img[src$="/bark/' + name + '.svg"]'),
  html
})).filter(({image}) => image);
if (!panels.length) return;

const controls = new Map();
const style = document.createElement('style');
style.textContent = `
  @media screen { .prose img.bark-static { display: none; } }
  @media print { .prose .bark-interactive { display: none; } }
`;
document.head.appendChild(style);

for (const {image, html} of panels) {
  const host = document.createElement('div');
  host.className = 'bark-interactive';
  const root = host.attachShadow({mode: 'open'});
  root.innerHTML = '<style>' + css + '</style>' + html;
  root.querySelectorAll('[id]').forEach(el => controls.set(el.id, el));
  image.after(host);
  image.classList.add('bark-static');
}
try {
function makeBarkDemo() {
  const X = [0, 2, 4], y = [1, 1, 0], grid = [0, 1, 2, 3, 4];
  const leafVar = 0.5, noiseVar = 0.1;
  const dot = (a, b) => a.reduce((s, x, j) => s + x * b[j], 0);

  // 観測の共分散を LLᵀ に分解し、L⁻¹ を掛ける。逆行列は作らない。
  function fit(id, cuts) {
    // 葉値 [a,b,c,d] のうち、各入力で使う2成分を選ぶ。
    const phi = grid.map(x => cuts.flatMap(t => x < t ? [1, 0] : [0, 1]));
    const kernel = phi.map(p => phi.map(q => leafVar * dot(p, q)));
    const L = X.map(() => X.map(() => 0));
    for (let i = 0; i < X.length; i++) {
      for (let j = 0; j <= i; j++) {
        const v = kernel[X[i]][X[j]] + (i === j ? noiseVar : 0) - dot(L[i], L[j]);
        L[i][j] = i === j ? Math.sqrt(v) : v / L[j][j];
      }
    }
    function whiten(v) {
      const z = X.map(() => 0);
      for (let i = 0; i < X.length; i++) z[i] = (v[i] - dot(L[i], z)) / L[i][i];
      return z;
    }

    const wy = whiten(y);
    const wk = kernel.map(row => whiten(X.map(x => row[x])));
    const mu = wk.map(k => dot(k, wy));
    const sd = wk.map((k, x) => Math.sqrt(Math.max(0, kernel[x][x] - dot(k, k))));
    // 森の事前確率は半々。周辺尤度に共通する定数は省く。
    const weight = Math.exp(-0.5 * dot(wy, wy)) / (L[0][0] * L[1][1] * L[2][2]);
    return {id, cuts, weight, mu, sd, kernel};
  }

  const models = [fit('B', [1, 2]), fit('A', [3, 4])];
  const total = models[0].weight + models[1].weight;
  for (const model of models) model.weight /= total;

  function ucb(kappa) {
    return grid.map(x => models.reduce((s, m) => s + m.weight * (m.mu[x] + kappa * m.sd[x]), 0));
  }
  return { models, ucb };
}

const $ = id => controls.get(id);
const demo = makeBarkDemo();
const A = demo.models.find(model=>model.id==='A');
const grid=[0,1,2,3,4], observed=[0,2,4];
const price=x=>Math.round(800+100*x).toLocaleString('ja-JP')+'円';
const f2=v=>v.toFixed(2).replace('-','−');
const f1=v=>v.toFixed(1).replace('-','−');

function plotPartition(x){
 const svg=$('partition'),levels=[1,1,1,.7,0];
 const edges=[0,2.5,3.5,4], values=[1,.7,0];
 const w=Math.max(236,svg.parentElement.clientWidth);
 const h=w<400?198:224, L=39,R=w-17,T=32,D=h-34;
 const color='#0066df';
 const compact=w<365;
 const lo=0,hi=1.15;
 const X=x=>L+x*(R-L)/4,Y=y=>D-(y-lo)/(hi-lo)*(D-T);
 svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.replaceChildren();
 const mark=(tag,props,txt)=>{
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(props))node.setAttribute(k,v);
  if(txt!=null)node.textContent=txt;
  svg.append(node);
 };
 const line=(x1,y1,x2,y2,stroke,width=1,dash='none')=>mark('line',{x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-dasharray':dash});
 const label=(x,y,str,col='#242424',anchor='middle',weight=450)=>mark('text',{x,y,fill:col,'font-size':compact?13:15,'font-weight':weight,'text-anchor':anchor},str);
 const dot=(x,y,r,stroke,fill,width=2)=>mark('circle',{cx:X(x),cy:Y(y),r,stroke,fill,'stroke-width':width});
 const index=Number(x>edges[1])+Number(x>edges[2]);
 mark('rect',{x:X(edges[index]),y:T-6,width:X(edges[index+1])-X(edges[index]),height:D-T+6,fill:'#edf5ff'});
 for(const v of [0,.7,1]){
  line(L-5,Y(v),R+6,Y(v),v===0?'#a2a2a2':'#e1e1e1',1);
  label(L-10,Y(v)+4,f1(v),'#242424','end');
 }
 line(L,T-7,L,D,'#151515');
 line(L,D,R+5,D,'#151515');
 grid.forEach(x=>line(X(x),D,X(x),D+4,'#151515'));
 for(const edge of edges.slice(1,-1)){
  line(X(edge),T-8,X(edge),D+6,'#7b7b7b',1.2,'4 4');
  label(X(edge),15,edge,color,'middle',650);
 }
 label(3,15,'f(x)','#151515','start',600);
 grid.forEach(i=>label(X(i),h-9,i,x===i?'#c52425':'#151515'));
 values.forEach((v,i)=>{
  line(X(edges[i]),Y(v),X(edges[i+1]),Y(v),color,2);
  if(i)dot(edges[i],v,2.9,color,'white',1.4);
  if(i<2)dot(edges[i+1],v,2.9,color,color,1.4);
 });
 for(const i of grid)if(i!==x)dot(i,levels[i],6,color,color,1);
 const y=levels[x];
 if(Y(y)<D-6)line(X(x),Y(y)+5,X(x),D+5,'#c52425',1.6,'3 3');
 dot(x,y,7,'#c52425','white',2.6); dot(x,y,3,'#c52425','#c52425',1);
}
function showProbe(){
 const x=+$('probe').value;
 const left1=x<=2.5,left2=x<=3.5;
 const first=left1 ? .8 : .5,second=left2 ? .2 : -.5;
 const part=Number(!left1)+Number(!left2);
 $('x-display').textContent=x;
 $('probe').setAttribute('aria-valuetext','x = '+x+'、価格は'+price(x));
 $('fig1').querySelectorAll('.tree').forEach((el,i)=>{
  const side=(i===0?left1:left2)?0:1;
  el.querySelectorAll('div').forEach((child,j)=>child.classList.toggle('reached',side===j));
  el.querySelectorAll('path').forEach((branch,j)=>{
   branch.setAttribute('stroke',j===side?'#0066df':'#151515');
   branch.setAttribute('stroke-width',j===side?'2':'1');
  });
 });
 const letters=['a + c','b + c','b + d'][part];
 const readout='f('+x+') = '+letters+' = '+f1(first)+(second<0?' − '+f1(-second):' + '+f1(second))+' = '+f1(first+second);
 $('probe-result').textContent=readout;
 $('probe-note').textContent=price(x)+'での週間売上の予測値は'+f1(9+first+second)+'万円です。';
 $('partition').setAttribute('aria-label','閾値2.5と3.5で区切った森Aの出力と、100円刻みの5つの価格候補。'+readout+'。'+$('probe-note').textContent);
 plotPartition(x);
}
if ($('partition')) {
  $('probe').oninput=showProbe;
  showProbe();
  new ResizeObserver(showProbe).observe($('fig1'));
}

let selected=3;
function densityPlot(){
 const svg=$('density'),w=Math.max(svg.parentElement.clientWidth,240),h=w<450?195:210,y0=h-46;
 const sx=x=>19+(x+2)*(w-38)/5,sy=p=>y0-p*(y0-24)/1.91;
 const pdf=(i,x)=>Math.exp(-.5*((x-A.mu[i])/A.sd[i])**2)/(Math.sqrt(2*Math.PI)*A.sd[i]);
 svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.replaceChildren();
 const add=(tag,props,txt)=>{
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.entries(props).forEach(([k,v])=>el.setAttribute(k,v));
  if(txt!==undefined)el.textContent=txt;svg.append(el);
 };
 const label=(x,y,text,anchor='middle')=>add('text',{x,y,'text-anchor':anchor,'font-size':14,fill:'#151515'},text);
 const color=i=>i===1?'#0066df':'#c52425';
 add('line',{x1:sx(-2),x2:sx(-2),y1:24,y2:y0,stroke:'#151515'});
 for(let v=-2;v<=3;v++){
  add('line',{x1:sx(v),x2:sx(v),y1:y0+4,y2:y0,stroke:'#151515'});
  label(sx(v),y0+16,String(v).replace('-','−'));
 }
 label(6,15,'確率密度','start');label(w/2,h-5,'9万円との差 f(x)（万円）');
 const path=(i,l,r)=>Array.from({length:201},(_,j)=>{
   const v=l+j*(r-l)/200;return (j===0?'M':'L')+sx(v)+' '+sy(pdf(i,v))
 }).join(' ');
 const lo=A.mu[selected]-A.sd[selected],hi=A.mu[selected]+A.sd[selected];
 add('path',{d:path(selected,lo,hi)+' L'+sx(hi)+' '+y0+' L'+sx(lo)+' '+y0+' Z',fill:color(selected),'fill-opacity':.15});
 add('line',{x1:sx(-2),x2:sx(3),y1:y0,y2:y0,stroke:'#151515'});
 for(const i of [3,1]){
  add('path',{d:path(i,-2,3),stroke:color(i),'stroke-width':selected===i?2.3:1.7,'stroke-dasharray':i===1?'none':'6 4',fill:'none'});
  add('circle',{cx:sx(A.mu[i]),cy:sy(pdf(i,A.mu[i])),r:3,fill:color(i)});
 }
 $('sd-caption').textContent='網掛け　'+price(selected)+'での平均 ± 1 標準偏差（'+f2(lo)+' 〜 '+f2(hi)+'万円）。区間確率は約68.3%。';
}
function showKernel(x){
 selected=x;densityPlot();
 const matrix=$('gram');matrix.replaceChildren();
 const add=(v,cls='')=>{const entry=document.createElement('span');entry.textContent=v;entry.className=cls;matrix.append(entry)};
 add('x');grid.forEach(i=>add(i));
 grid.forEach(i=>{
  add(i);
  grid.forEach(j=>add(A.kernel[i][j],'k'+(2*A.kernel[i][j])+(x===i&&observed.includes(j)?' hilite':'')));
 });
 $('kvector').textContent='[ '+observed.map(i=>A.kernel[x][i]).join('， ')+' ]';
 $('gp-result').textContent='予測平均 '+f2(A.mu[x])+'　標準偏差 '+f2(A.sd[x]);
 $('gp-why').textContent=x===1?'0、2と両方の木で葉を共有する。':'各観測点と共有する葉は1個である。';
 [1,3].forEach(i=>$('k'+i).setAttribute('aria-pressed',String(x===i)));
}
if ($('gram')) {
  $('k1').onclick=()=>showKernel(1);
  $('k3').onclick=()=>showKernel(3);
  showKernel(3);
  new ResizeObserver(densityPlot).observe($('density').parentElement);
}

const means=demo.ucb(0);
function scoreView(){
 const cap=$('limited').checked?2:4, k=+$('kappa').value;
 const scores=demo.ucb(k), options=$('include').checked?grid:[1,3];
 const best=options.filter(i=>i<=cap).reduce((b,i)=>scores[i]>scores[b]?i:b);
 const totals=scores.map(value=>value.toFixed(4));
 $('kv').textContent=k.toFixed(2);
 $('scores').replaceChildren(...options.map(i=>{
  const row=document.createElement('div'),label=document.createElement('span'),bar=document.createElement('div'),first=document.createElement('i'),second=document.createElement('i'),label2=document.createElement('span');
  row.className='barrow'+(i>cap?' no':best===i?' winner':'');label.textContent='x='+i;bar.className='bar';
  const amount=document.createElement('small');amount.textContent=price(i);label.append(amount);
  first.style.width=100*means[i]/2.65+'%';second.style.width=100*(scores[i]-means[i])/2.65+'%';
  bar.append(first,second);
  label2.textContent=i>cap?'対象外':totals[i];
  row.setAttribute('aria-label',price(i)+'、x = '+i+'、平均'+f2(means[i])+'、探索項'+f2(scores[i]-means[i])+'、合計'+totals[i]+(i>cap?'。対象外':''));
  row.append(label,bar,label2);return row;
 }));
 $('decision').textContent='次に試す価格　'+price(best)+'（x = '+best+'）　UCBの事後平均 '+totals[best];
}
if ($('kappa')) {
  ['include','limited','kappa'].forEach(id=>$(id).addEventListener('input',scoreView));scoreView();
}
} catch (error) {
  for (const {image} of panels) {
    image.classList.remove('bark-static');
    image.nextElementSibling.remove();
  }
  console.error(error);
}
})();
