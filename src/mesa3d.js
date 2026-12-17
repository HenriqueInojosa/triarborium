/* Dados 3D dentro dos papéis da mesa de dados (modo pergaminho).
   Um único renderizador WebGL desenha os dados de todos os papéis: cada papel tem um <canvas> 2D
   e recebe a imagem pronta. Todos os tipos: d4, d6, d8, d10, d12, d20 e d% (dezena + unidade).
   A jogada segue o painel grande: cai, quica nas bordas, rola até parar deitado numa face
   e então vira de pé mostrando o resultado. */
import * as THREE from 'three';
import { rotationGroup, topFace, pickSym } from './simetria.js';

const V3=THREE.Vector3,Q=THREE.Quaternion,RED='#8a1f14',INK='#2b1d10';
const PX=29;                                  /* pixels por unidade: um d20 fica com ~62 px */
const ROLL=1.05,HOLD=.1,TURN=.35,TOTAL=ROLL+HOLD+TURN,STAG=.07;
const D20=[20,8,14,2,12,4,18,10,16,6,1,13,7,19,9,17,3,15,5,11];

const VERT=`varying vec2 vUv;varying vec3 vN;
void main(){vUv=uv;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const FRAG=`uniform sampler2D map;uniform vec2 cells;uniform float glow,dim;varying vec2 vUv;varying vec3 vN;
void main(){vec3 n=normalize(vN);float l=clamp(dot(n,normalize(vec3(-.5,.8,.9))),0.,1.);
  vec3 c=texture2D(map,vUv).rgb;c*=.62+.45*l;
  vec2 p=vUv*cells*7.;float d1=abs(fract(p.x+p.y)-.5),d2=abs(fract(p.x-p.y)-.5);
  float a1=fwidth(p.x+p.y)*.75,a2=fwidth(p.x-p.y)*.75;
  float h1=1.-smoothstep(.16-a1,.16+a1,d1),h2=1.-smoothstep(.16-a2,.16+a2,d2);
  float sh=1.-l;c=mix(c,vec3(.24,.15,.07),clamp(h1*smoothstep(.35,.6,sh)+h2*smoothstep(.55,.8,sh),0.,1.)*.55);
  c+=vec3(1.,.81,.48)*glow*pow(max(n.z,0.),3.)*.25;
  c=mix(c,vec3(.55,.47,.36),dim);
  gl_FragColor=vec4(c,1.);}`;

/* ---------- formas ---------- */
function d10Geo(){
  /* trapezoedro pentagonal: a altura do anel é resolvida para que cada pipa fique plana */
  const r=1,h=1.12,ang=k=>k*Math.PI*2/5;
  const pts=z=>({T:new V3(0,0,h),U:k=>new V3(r*Math.cos(ang(k)),r*Math.sin(ang(k)),z),L:k=>new V3(r*Math.cos(ang(k)+Math.PI/5),r*Math.sin(ang(k)+Math.PI/5),-z)});
  const det=z=>{const P=pts(z),a=P.U(0).sub(P.T),b=P.L(0).sub(P.T),c=P.U(1).sub(P.T);return a.dot(b.clone().cross(c))};
  let lo=.001,hi=1;for(let i=0;i<50;i++){const m=(lo+hi)/2;if(det(lo)*det(m)<=0)hi=m;else lo=m}
  const P=pts(lo),B=new V3(0,0,-h),tris=[];
  for(let k=0;k<5;k++){tris.push([P.T,P.U(k),P.L(k)],[P.T,P.L(k),P.U(k+1)],[B,P.L(k+1),P.U(k+1)],[B,P.U(k+1),P.L(k)])}
  const arr=[];for(const t of tris){const n=t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])),c=t[0].clone().add(t[1]).add(t[2]);
    const o=n.dot(c)<0?[t[0],t[2],t[1]]:t;o.forEach(v=>arr.push(v.x,v.y,v.z))}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(arr,3));g.scale(.92,.92,.92);return g;
}
const SHAPES={
  4:()=>new THREE.TetrahedronGeometry(1.25),
  6:()=>new THREE.BoxGeometry(1.3,1.3,1.3),
  8:()=>new THREE.OctahedronGeometry(1.12),
  10:d10Geo,pct:d10Geo,
  12:()=>new THREE.DodecahedronGeometry(1.08),
  20:()=>new THREE.IcosahedronGeometry(1.08),
};
const LABELS={
  4:['1','2','3','4'],6:['1','2','3','4','5','6'],8:['1','2','3','4','5','6','7','8'],
  10:['1','2','3','4','5','6','7','8','9','0'],pct:['00','10','20','30','40','50','60','70','80','90'],
  12:['1','2','3','4','5','6','7','8','9','10','11','12'],20:D20.map(String),
};
const FONT={4:.4,6:.52,8:.42,10:.4,pct:.34,12:.42,20:.37};

const kits={};
function kit(kind){
  if(kits[kind])return kits[kind];
  let geo=SHAPES[kind]();geo=geo.index?geo.toNonIndexed():geo;
  const pos=geo.attributes.position,nt=pos.count/3;
  /* agrupa triângulos coplanares em faces (o d12 do three vem com cada pentágono em 3 triângulos) */
  const faces=[];
  for(let i=0;i<nt;i++){
    const a=new V3().fromBufferAttribute(pos,i*3),b=new V3().fromBufferAttribute(pos,i*3+1),c=new V3().fromBufferAttribute(pos,i*3+2);
    const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    let f=faces.find(f=>f.nrm.dot(n)>.999);if(!f){f={nrm:n,tris:[],vs:[]};faces.push(f)}
    f.tris.push(i);for(const v of [a,b,c])if(!f.vs.some(w=>w.distanceTo(v)<1e-4))f.vs.push(v);
  }
  const labels=LABELS[kind],N=faces.length,cols=Math.ceil(Math.sqrt(N)),rows=Math.ceil(N/cols),cs=128;
  const cv=document.createElement('canvas');cv.width=cols*cs;cv.height=rows*cs;const g=cv.getContext('2d');
  g.fillStyle='#e9dbb8';g.fillRect(0,0,cv.width,cv.height);
  let sd=11;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let i=0;i<40*N;i++){const x=rnd()*cv.width,y=rnd()*cv.height,r=6+rnd()*24,gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,`rgba(${rnd()<.5?'150,110,60':'255,248,225'},${rnd()*.08})`);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)}
  g.textAlign='center';g.textBaseline='middle';g.fillStyle=RED;
  const uv=new Float32Array(pos.count*2);
  faces.forEach((f,i)=>{
    const c=f.vs.reduce((s,v)=>s.add(v),new V3()).divideScalar(f.vs.length);
    /* "cima" do número: o meio de uma aresta no quadrado (d6), a ponta comprida na pipa (d10), um vértice nos demais */
    let up;
    if(f.vs.length===4&&kind===6)up=f.vs[0].clone().add(f.vs.find(v=>Math.abs(v.distanceTo(f.vs[0])-f.vs[0].distanceTo(c)*Math.SQRT2)<1e-3)||f.vs[1]).multiplyScalar(.5).sub(c);
    else if(f.vs.length===4)up=f.vs.reduce((m,v)=>v.distanceTo(c)>m.distanceTo(c)?v:m).clone().sub(c);
    else up=f.vs[0].clone().sub(c);
    up.sub(f.nrm.clone().multiplyScalar(up.dot(f.nrm))).normalize();
    const right=up.clone().cross(f.nrm).normalize(),rho=Math.max(...f.vs.map(v=>v.distanceTo(c)));
    const col=i%cols,row=Math.floor(i/cols),u0=(col+.5)/cols,v0=1-(row+.5)/rows,s=.47/rho;
    for(const t of f.tris)for(let k=0;k<3;k++){const v=new V3().fromBufferAttribute(pos,t*3+k).sub(c);
      uv[(t*3+k)*2]=u0+v.dot(right)*s/cols;uv[(t*3+k)*2+1]=v0+v.dot(up)*s/rows}
    /* na pipa do d10 o número desce um pouco, para o lado largo */
    const lab=labels[i]||'',px=col*cs+cs/2,py=row*cs+cs/2+(f.vs.length===4&&kind!==6?cs*.08:kind===4?cs*.06:0);
    g.font=`${Math.round(cs*FONT[kind]*(lab.length>1?.82:1))}px 'IM Fell English',Georgia,serif`;g.fillText(lab,px,py);
    if(lab==='6'||lab==='9')g.fillRect(px-cs*.07,py+cs*FONT[kind]*.42,cs*.14,cs*.02);
    f.c=c;f.up=up;f.label=lab;
  });
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.computeVertexNormals();
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  const R=Math.max(...faces.flatMap(f=>f.vs.map(v=>v.length())));
  return kits[kind]={geo,edges:new THREE.EdgesGeometry(geo,20),tex,faces,cells:new THREE.Vector2(cols,rows),R};
}
function restFor(k,label){
  const f=k.faces.find(f=>f.label===label)||k.faces[0];
  const q1=new Q().setFromUnitVectors(f.nrm,new V3(0,0,1)),up=f.up.clone().applyQuaternion(q1);
  /* um leve tombo para a luz pegar as faces do lado e o dado não parecer chapado (sobretudo o d6) */
  return TILT.clone().multiply(new Q().setFromAxisAngle(new V3(0,0,1),Math.atan2(up.x,up.y)).multiply(q1));
}
const TILT=new Q().setFromEuler(new THREE.Euler(-.38,.3,0));

/* ---------- física: igual à do painel, em escala de papel ---------- */
const rng=seed=>{let a=(seed*4294967295)>>>0||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
function simulate(seed,[L,Rt,B,T],c,R,k){
  const rnd=rng(seed),side=rnd()<.5?-1:1,dt=1/240;
  const p=new V3(side<0?L-R*1.4:Rt+R*1.4,(B+T)/2+(rnd()-.5)*(T-B)*.5,1.6);
  const v=new V3(-side*(9+rnd()*4),(rnd()-.5)*5,.3);
  const w=new V3((rnd()-.5)*7,(rnd()-.5)*7,(rnd()-.5)*4).add(new V3(0,0,1).cross(v).multiplyScalar(.45));
  const q=new Q().setFromEuler(new THREE.Euler(rnd()*6,rnd()*6,rnd()*6));
  const kick=f=>w.add(new V3((rnd()-.5)*f,(rnd()-.5)*f,(rnd()-.5)*f*.6));
  let inside=false;const track=[];
  for(let i=0,n=Math.round(ROLL/dt);i<=n;i++){
    const tt=i*dt;v.z-=34*dt;p.addScaledVector(v,dt);
    if(p.z<0){p.z=0;if(v.z<-1.2){v.z=-v.z*.4;v.x*=.86;v.y*=.86;kick(3)}else v.z=0}
    if(!inside&&p.x>L&&p.x<Rt)inside=true;
    if(inside){
      if(p.x<L){p.x=L;v.x=Math.abs(v.x)*.7;kick(5)}if(p.x>Rt){p.x=Rt;v.x=-Math.abs(v.x)*.7;kick(5)}
      if(p.y<B){p.y=B;v.y=Math.abs(v.y)*.7;kick(5)}if(p.y>T){p.y=T;v.y=-Math.abs(v.y)*.7;kick(5)}
    }
    if(p.z===0){const f=Math.exp(-1.6*dt);v.x*=f;v.y*=f;
      const pull=Math.min(1,Math.max(0,(tt-.3)/.2));
      if(pull>0){const kk=70*pull,d=2*Math.sqrt(kk);v.x+=(kk*(c.x-p.x)-d*v.x)*dt;v.y+=(kk*(c.y-p.y)-d*v.y)*dt}
      w.lerp(new V3(-v.y,v.x,0).multiplyScalar(.55/R),1-Math.exp(-8*dt))}
    else w.multiplyScalar(Math.exp(-.8*dt));
    const a=w.length()*dt;if(a>0)q.premultiply(new Q().setFromAxisAngle(w.clone().normalize(),a));
    if(i%4===0)track.push({p:p.clone(),q:q.clone()});
  }
  const fl=k.faces[topFace(k.faces,q)],nb=fl.nrm.clone().applyQuaternion(q);
  return {track,qFace:new Q().setFromUnitVectors(nb,new V3(0,0,1)).multiply(q),landed:fl};
}
const smooth=x=>x*x*(3-2*x),inOut=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;

/* ---------- renderizador compartilhado ---------- */
let R3=null,cam=null,shadowTex=null;
function renderer(){
  if(R3)return R3;
  const cv=document.createElement('canvas');R3=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:true});
  R3.setClearColor(0x000000,0);R3.autoClear=false;
  cam=new THREE.PerspectiveCamera(30,1,.1,80);
  const sc=document.createElement('canvas');sc.width=sc.height=64;const sg=sc.getContext('2d'),gr=sg.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(43,29,16,.6)');gr.addColorStop(.45,'rgba(43,29,16,.3)');gr.addColorStop(1,'rgba(43,29,16,0)');sg.fillStyle=gr;sg.fillRect(0,0,64,64);
  shadowTex=new THREE.CanvasTexture(sc);
  return R3;
}

/* "20:17:k,6:3:d" → dados a mostrar (o d% vira dois d10: dezena e unidade) */
function parseSpec(spec){
  const out=[];
  for(const part of String(spec||'').split(',')){if(!part)continue;
    const [s,v,fl]=part.split(':');const n=Math.trunc(Number(v))||0,sides=Number(s);
    const base={dim:fl&&fl.includes('d')?1:0,glow:fl&&fl.includes('c')?1:0};
    if(sides===100){const m=n%100;out.push({kind:'pct',label:String(Math.floor(m/10)*10).padStart(2,'0'),...base},{kind:10,label:String(m%10),...base})}
    else if(SHAPES[sides]){const lab=sides===10?String(n%10):String(n);out.push({kind:sides,label:lab,...base})}
  }
  return out.slice(0,8);
}

function sceneFor(cv,spec,seed,area){
  const w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return null;
  const dice=parseSpec(spec);if(!dice.length)return null;
  renderer();                                  /* cria a textura da sombra antes de montar a cena */
  const scene=new THREE.Scene(),U=x=>x/PX;
  /* espaço útil: o papel inteiro, menos a faixa do total à direita (quando há) */
  const aw=area?area.w:w,cx=U(aw/2-w/2),n=dice.length,gap=2.3;
  /* vários dados: escolhe quantas fileiras deixam os dados maiores, encolhendo só o necessário */
  let fit={s:0,r:1};for(let r=1;r<=3;r++){const per=Math.ceil(n/r),sc=Math.min(1,(U(aw)-.3)/(per*gap),(U(h)-.2)/(r*gap*.92));if(sc>fit.s+.01)fit={s:sc,r}}
  const sc=fit.s,rowsN=fit.r,perRow=Math.ceil(n/rowsN),g2=gap*sc,rr=1.05*sc;
  const bounds=[-w/2/PX+rr,U(aw-w/2)-rr,-h/2/PX+rr,h/2/PX-rr];
  const items=dice.map((d,i)=>{
    const k=kit(d.kind),mat=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,
      uniforms:{map:{value:k.tex},cells:{value:k.cells},glow:{value:0},dim:{value:d.dim*.45}}});
    const mesh=new THREE.Mesh(k.geo,mat),edges=new THREE.LineSegments(k.edges,new THREE.LineBasicMaterial({color:INK,transparent:true,opacity:d.dim?.5:1}));
    const out=new THREE.Mesh(k.geo,new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}));out.scale.setScalar(1.045);
    const grp=new THREE.Group();grp.add(out,mesh,edges);grp.scale.setScalar(sc);scene.add(grp);
    const sh=new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.6),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));sh.position.z=-1.4;scene.add(sh);
    const r=Math.floor(i/perRow),inRow=Math.min(perRow,n-r*perRow),col=i%perRow;
    const slot=new V3(cx+(col-(inRow-1)/2)*g2,(rowsN-1)/2*g2*.92-r*g2*.92,0);
    const sim=simulate((seed*7.31+i*.137)%1,bounds,slot,rr,k);
    /* cai direto no número sorteado: a simetria do sólido leva a face em que a física parou até a face do resultado */
    const rest=restFor(k,d.label),fr=k.faces.find(f=>f.label===d.label)||k.faces[0];
    k.group=k.group||rotationGroup(k.faces);
    return {d,k,grp,mat,sh,slot,sc,rest,...sim,S:pickSym(k.group,fr.nrm,sim.landed.nrm,sim.qFace,rest),delay:i*STAG};
  });
  return {scene,items,w,h,total:TOTAL+(n-1)*STAG};
}
function pose(it,t){
  t-=it.delay;let pos,q,lift=0;
  if(t<=0){it.grp.visible=it.sh.visible=false;return}
  it.grp.visible=it.sh.visible=true;
  if(t<ROLL){const tr=it.track,f=t/ROLL*(tr.length-1),i=Math.floor(f),u=f-i,A=tr[i],B=tr[Math.min(i+1,tr.length-1)];
    pos=A.p.clone().lerp(B.p,u);q=A.q.clone().slerp(B.q,u);const e=smooth(Math.max(0,(t-(ROLL-.3))/.3));pos.lerp(it.slot,e);q.slerp(it.qFace,e).multiply(it.S)}
  else if(t<ROLL+HOLD){pos=it.slot.clone();q=it.qFace.clone().multiply(it.S)}
  else{const u=Math.min(1,(t-ROLL-HOLD)/TURN);pos=it.slot.clone();q=it.qFace.clone().multiply(it.S).slerp(it.rest,inOut(u));lift=Math.sin(u*Math.PI)*.1*it.sc}
  pos.z+=lift;it.grp.position.set(pos.x,pos.y,pos.z*1.1);it.grp.quaternion.copy(q);
  it.sh.position.set(pos.x+(.3+pos.z*.4)*it.sc,pos.y-(.38+pos.z*.5)*it.sc,-1.4);it.sh.scale.setScalar((.65+pos.z*.3)*it.sc);it.sh.material.opacity=Math.max(.15,.9-pos.z*.45);
  const done=t>=ROLL+HOLD+TURN;it.mat.uniforms.glow.value=done&&it.d.glow?Math.min(1,(t-ROLL-HOLD-TURN)/.2):0;
}
function draw(cv,S,t){
  const r=renderer(),dpr=Math.min(devicePixelRatio||1,2),W=Math.round(S.w*dpr),H=Math.round(S.h*dpr);
  const cur=r.getSize(new THREE.Vector2());if(cur.x<W||cur.y<H)r.setSize(Math.max(cur.x,W),Math.max(cur.y,H),false);
  const full=r.getSize(new THREE.Vector2());
  for(const it of S.items)pose(it,t);
  cam.aspect=S.w/S.h;cam.position.set(0,0,S.h/PX/(2*Math.tan(Math.PI/12)));cam.updateProjectionMatrix();
  /* desenha no canto de cima do canvas compartilhado e copia para o papel */
  r.setViewport(0,full.y-H,W,H);r.setScissor(0,full.y-H,W,H);r.setScissorTest(true);r.clear();r.render(S.scene,cam);
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
  const g=cv.getContext('2d');g.clearRect(0,0,W,H);g.drawImage(r.domElement,0,0,W,H,0,0,W,H);
}

function dispose(S){S.scene.traverse(o=>{if(o.material)o.material.dispose();if(o.geometry&&o.geometry.type==='PlaneGeometry')o.geometry.dispose()})}

/* ---------- papéis animando ---------- */
const live=new Set();let raf=0;
function loop(now){
  raf=0;for(const a of live){if(!a.cv.isConnected){live.delete(a);dispose(a.S);continue}
    const t=(now-a.t0)/1000;draw(a.cv,a.S,Math.min(t,a.S.total+.3));if(t>a.S.total+.3){live.delete(a);dispose(a.S)}}
  if(live.size)raf=requestAnimationFrame(loop);
}
/* pinta um papel: fresh = rolagem que acabou de cair (anima); senão desenha já parado no resultado */
export function paintFelt(cv,{spec,seed=Math.random(),fresh=false,area=null}){
  const S=sceneFor(cv,spec,seed,area);if(!S)return false;
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!fresh||calm){draw(cv,S,S.total+.3);dispose(S);return true}
  draw(cv,S,0);live.add({cv,S,t0:performance.now()});if(!raf)raf=requestAnimationFrame(loop);
  return true;
}
/* para o vídeo de prévia: desenha o instante t (s) */
export function paintAt(cv,opts,t){const S=sceneFor(cv,opts.spec,opts.seed,opts.area);if(S)draw(cv,S,t);return S}
