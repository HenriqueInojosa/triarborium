/* d20 em 3D no estilo dos dados do v2 (pergaminho, contorno de tinta, números em vermelho-sangue
   e hachura nas faces na sombra). Gira de verdade e para com o resultado virado para a tela. */
import * as THREE from 'three';
import { rotationGroup, topFace, pickSym } from './simetria.js';

const INK='#2b1d10',RED='#8a1f14';
/* números das 20 faces, na ordem dos triângulos do IcosahedronGeometry */
const NUMS=[20,8,14,2,12,4,18,10,16,6,1,13,7,19,9,17,3,15,5,11];

function atlas(){
  const cw=128,ch=112,cv=document.createElement('canvas');cv.width=cw*5;cv.height=ch*4;
  const g=cv.getContext('2d');
  g.fillStyle='#e9dbb8';g.fillRect(0,0,cv.width,cv.height);
  /* manchas sempre iguais (semente fixa), para o dado não mudar de cara entre um quadro e outro */
  let sd=7;const rand=()=>(sd=(sd*16807)%2147483647)/2147483647;
  /* manchas suaves de pergaminho */
  for(let i=0;i<260;i++){const x=rand()*cv.width,y=rand()*cv.height,r=6+rand()*26;
    const gr=g.createRadialGradient(x,y,0,x,y,r);const a=rand()*.08;
    gr.addColorStop(0,`rgba(${rand()<.5?'150,110,60':'255,248,225'},${a})`);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)}
  g.textAlign='center';g.textBaseline='middle';
  NUMS.forEach((n,i)=>{const cx=(i%5)*cw+cw/2,cy=Math.floor(i/5)*ch+ch*0.6;
    g.font=`${n===20?40:36}px 'IM Fell English',Georgia,serif`;g.fillStyle=RED;g.fillText(String(n),cx,cy);
    if(n===6||n===9){g.fillRect(cx-9,cy+18,18,2.5)}});
  const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  return {t,cw:1/5,ch:1/4};
}

/* sombra feita de hachura: quanto menos luz, mais traços cruzados (como nos dados desenhados) */
const VERT=`varying vec2 vUv;varying vec3 vN;varying vec3 vV;
void main(){vUv=uv;vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`;
const FRAG=`uniform sampler2D map;uniform vec3 L;uniform float glow;uniform vec3 glowC;varying vec2 vUv;varying vec3 vN;varying vec3 vV;
void main(){vec3 n=normalize(vN);float l=clamp(dot(n,normalize(L)),0.,1.);
  vec3 c=texture2D(map,vUv).rgb;c*=.62+.45*l;
  /* hachura presa à face (não à tela), com borda suave: não tremula quando o dado se mexe */
  vec2 p=vUv*vec2(5.,4.)*9.;float d1=abs(fract(p.x+p.y)-.5),d2=abs(fract(p.x-p.y)-.5);
  float aa1=fwidth(p.x+p.y)*.75,aa2=fwidth(p.x-p.y)*.75;
  float h1=1.-smoothstep(.16-aa1,.16+aa1,d1),h2=1.-smoothstep(.16-aa2,.16+aa2,d2);
  float sh=1.-l;float hatch=h1*smoothstep(.35,.6,sh)+h2*smoothstep(.55,.8,sh);
  c=mix(c,vec3(.24,.15,.07),clamp(hatch,0.,1.)*.55);
  c+=glowC*glow*pow(max(dot(n,vec3(0,0,1)),0.),3.)*.22;
  gl_FragColor=vec4(c,1.);}`;

export function createDie(canvas){
  /* a tela inteira é o palco: o dado vem de fora da tela e para no ponto marcado por anchor() */
  const PX=46,dpr=Math.min(devicePixelRatio||1,1.5);let W=innerWidth,H=innerHeight,ax=0,ay=0;
  const r=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
  r.setPixelRatio(dpr);r.setSize(W,H,false);
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,W/H,.1,50);let redraw=()=>{};
  /* mudar o tamanho apaga o canvas: redesenha o último quadro logo em seguida */
  const fit=()=>{W=innerWidth;H=innerHeight;r.setSize(W,H,false);cam.aspect=W/H;cam.position.set(0,0,H/PX/(2*Math.tan(Math.PI/12)));cam.updateProjectionMatrix();redraw()};fit();addEventListener('resize',fit);
  const geo=new THREE.IcosahedronGeometry(1.25,0).toNonIndexed();
  const pos=geo.attributes.position,uv=new Float32Array(pos.count*2),{t,cw,ch}=atlas();
  const faces=[];
  for(let f=0;f<20;f++){
    const a=new THREE.Vector3().fromBufferAttribute(pos,f*3),b=new THREE.Vector3().fromBufferAttribute(pos,f*3+1),c=new THREE.Vector3().fromBufferAttribute(pos,f*3+2);
    const u0=(f%5)*cw,v0=1-(Math.floor(f/5)+1)*ch;
    /* o vértice "a" fica em cima do número */
    const tri=[[.5,.97],[.06,.2],[.94,.2]];
    [a,b,c].forEach((_,k)=>{uv[(f*3+k)*2]=u0+tri[k][0]*cw;uv[(f*3+k)*2+1]=v0+tri[k][1]*ch});
    const ctr=a.clone().add(b).add(c).divideScalar(3),nrm=ctr.clone().normalize(),up=a.clone().sub(ctr).normalize();
    /* corrige a orientação se o triângulo veio espelhado */
    const cross=b.clone().sub(a).cross(c.clone().sub(a));if(cross.dot(nrm)<0){[uv[(f*3+1)*2],uv[(f*3+2)*2]]=[uv[(f*3+2)*2],uv[(f*3+1)*2]]}
    faces.push({n:NUMS[f],nrm,up,vs:[a,b,c]});
  }
  geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  const mat=new THREE.ShaderMaterial({vertexShader:VERT,fragmentShader:FRAG,uniforms:{map:{value:t},L:{value:new THREE.Vector3(-.5,.8,.9)},glow:{value:0},glowC:{value:new THREE.Color('#ffcf7a')}}});
  const mesh=new THREE.Mesh(geo,mat);
  const edges=new THREE.LineSegments(new THREE.EdgesGeometry(geo),new THREE.LineBasicMaterial({color:INK}));
  const outline=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:INK,side:THREE.BackSide}));outline.scale.setScalar(1.035);
  const die=new THREE.Group();die.add(outline,mesh,edges);scene.add(die);

  /* rotação final: a face do resultado de frente e com o número em pé */
  function restFor(n){
    const f=faces.find(x=>x.n===n)||faces[0];
    const q1=new THREE.Quaternion().setFromUnitVectors(f.nrm,new THREE.Vector3(0,0,1));
    const up=f.up.clone().applyQuaternion(q1);
    const ang=Math.atan2(up.x,up.y);
    const q2=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),ang);
    return q2.multiply(q1);
  }
  /* sombra no "tampo": fica atrás do dado e se afasta/espalha quando ele está no ar */
  const sc=document.createElement('canvas');sc.width=sc.height=128;const sg=sc.getContext('2d'),grd=sg.createRadialGradient(64,64,0,64,64,64);
  grd.addColorStop(0,'rgba(43,29,16,.7)');grd.addColorStop(.45,'rgba(43,29,16,.35)');grd.addColorStop(1,'rgba(43,29,16,0)');sg.fillStyle=grd;sg.fillRect(0,0,128,128);
  const shT=new THREE.CanvasTexture(sc),shM=new THREE.MeshBasicMaterial({map:shT,transparent:true,depthWrite:false});
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(3.2,3.2),shM);shadow.position.z=-1.6;scene.add(shadow);

  let rest=restFor(20),track=[],bx=[-3,3,-2,2];
  const R=1.05,V3=THREE.Vector3,Q=THREE.Quaternion,smooth=x=>x*x*(3-2*x);
  const rng=seed=>{let a=(seed*4294967295)>>>0||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
  /* simula o arremesso: entra pela lateral do painel, bate nas paredes, quica na mesa e rola até perder a força.
     Grava 60 quadros por segundo; no fim o dado é levado com suavidade até o centro, já na face sorteada. */
  /* tempos (s): rola até parar deitado numa face, pausa, e só então vira de pé no resultado */
  const ROLL=1.85,SNAP=0,HOLD=.18,TURN=.45,TOTAL=ROLL+SNAP+HOLD+TURN;
  let qEnd=new Q(),qFace=new Q(),S=new Q(),group=null;
  function simulate(seed){
    const rnd=rng(seed),[L,Rt,B,T]=bx,side=rnd()<.5?-1:1,dt=1/240,c=new V3(ax,ay,0);
    const p=new V3(side<0?L-R*1.6:Rt+R*1.6,(B+T)/2+(rnd()-.5)*(T-B)*.6,2.4);
    const v=new V3(-side*(11+rnd()*4),(rnd()-.5)*9,.5);
    const w=new V3((rnd()-.5)*7,(rnd()-.5)*7,(rnd()-.5)*4).add(new V3(0,0,1).cross(v).multiplyScalar(.45));
    const q=new Q().setFromEuler(new THREE.Euler(rnd()*6,rnd()*6,rnd()*6));
    let inside=false;const out=[];
    const kick=f=>w.add(new V3((rnd()-.5)*f,(rnd()-.5)*f,(rnd()-.5)*f*.6));
    for(let i=0,n=Math.round(ROLL/dt);i<=n;i++){
      const tt=i*dt;
      v.z-=34*dt;p.addScaledVector(v,dt);
      if(p.z<0){p.z=0;if(v.z<-1.2){v.z=-v.z*.42;v.x*=.86;v.y*=.86;kick(3)}else v.z=0}
      if(!inside&&p.x>L&&p.x<Rt)inside=true;
      if(inside){
        if(p.x<L){p.x=L;v.x=Math.abs(v.x)*.72;v.y+=(rnd()-.5)*3;kick(5)}
        if(p.x>Rt){p.x=Rt;v.x=-Math.abs(v.x)*.72;v.y+=(rnd()-.5)*3;kick(5)}
        if(p.y<B){p.y=B;v.y=Math.abs(v.y)*.72;kick(5)}
        if(p.y>T){p.y=T;v.y=-Math.abs(v.y)*.72;kick(5)}
      }
      if(p.z===0){
        /* atrito que aumenta com o tempo e, na segunda metade, uma mola leve que leva o dado rolando até o centro */
        const f=Math.exp(-1.6*dt);v.x*=f;v.y*=f;
        /* mola amortecida (sem passar do ponto): freia o dado e o leva rolando até o centro, parando de mansinho */
        const pull=Math.min(1,Math.max(0,(tt-.6)/.3));
        if(pull>0){const k=40*pull,d=2*Math.sqrt(k);v.x+=(k*(c.x-p.x)-d*v.x)*dt;v.y+=(k*(c.y-p.y)-d*v.y)*dt}
        /* no chão o giro segue o rolamento (eixo perpendicular ao movimento): parou de andar, parou de girar */
        const roll=new V3(-v.y,v.x,0).multiplyScalar(.55/R);w.lerp(roll,1-Math.exp(-8*dt))}
      else w.multiplyScalar(Math.exp(-.8*dt));
      const ang=w.length()*dt;if(ang>0)q.premultiply(new Q().setFromAxisAngle(w.clone().normalize(),ang));
      if(i%4===0)out.push({p:p.clone(),q:q.clone()});
    }
    /* face que ficou mais virada para a tela: o dado assenta nela, como um dado de verdade */
    qEnd=q.clone();let best=-2,nb=null;
    for(const f of faces){const nw=f.nrm.clone().applyQuaternion(qEnd);if(nw.z>best){best=nw.z;nb=nw}}
    qFace=new Q().setFromUnitVectors(nb,new V3(0,0,1)).multiply(qEnd);
    return out;
  }
  const inOut=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
  return {
    set(n,seed=Math.random()){
      rest=restFor(n);track=simulate(seed);
      /* a física decide a face em que ele para; a simetria faz essa face ser a do número sorteado */
      group=group||rotationGroup(faces);const fr=faces.find(f=>f.n===n)||faces[0];
      S=pickSym(group,fr.nrm,faces[topFace(faces,qFace)].nrm,qFace,rest);
    },
    anchor(px,py){ax=(px-W/2)/PX;ay=(H/2-py)/PX;redraw()},
    /* paredes do painel, em pixels da tela (esquerda, cima, direita, baixo) */
    bounds(l,t,r2,b){bx=[(l-W/2)/PX+R,(r2-W/2)/PX-R,(H/2-b)/PX+R,(H/2-t)/PX-R]},
    /* p: 0 → 1 ao longo de toda a jogada; depois disso o dado fica parado. glow: brilho do resultado */
    draw(p,glow=0){
      redraw=()=>this.draw(p,glow);
      if(!track.length)return;
      const t=Math.min(1,Math.max(0,p))*TOTAL,ctr=new V3(ax,ay,0);
      let pos,q,lift=0;
      if(t<ROLL){
        const f=t/ROLL*(track.length-1),i=Math.floor(f),u=f-i,A=track[i],Bq=track[Math.min(i+1,track.length-1)];
        pos=A.p.clone().lerp(Bq.p,u);q=A.q.clone().slerp(Bq.q,u);
        /* no fim da rolagem ele vai deitando na face de baixo enquanto freia, sem parar e recomeçar */
        const e=smooth(Math.max(0,(t-(ROLL-.45))/.45));
        pos.lerp(ctr,e);q.slerp(qFace,e).multiply(S);
      }else if(t<ROLL+SNAP+HOLD){
        pos=ctr.clone();q=qFace.clone().multiply(S);
      }else{
        /* já caiu no resultado: só endireita o número, girando um pouco no lugar */
        const u=Math.min(1,(t-ROLL-SNAP-HOLD)/TURN);pos=ctr.clone();q=qFace.clone().multiply(S).slerp(rest,inOut(u));lift=Math.sin(u*Math.PI)*.12;
      }
      pos.z+=lift;
      die.position.set(pos.x,pos.y,pos.z*1.2);die.quaternion.copy(q);
      const h=pos.z;
      shadow.position.set(pos.x+.35+h*.45,pos.y-.45-h*.55,-1.6);
      shadow.scale.setScalar(.7+h*.3);shM.opacity=Math.max(.15,.95-h*.4);
      mat.uniforms.glow.value=glow;r.render(scene,cam);
    },
    dispose(){removeEventListener('resize',fit);shT.dispose();shM.dispose();geo.dispose();mat.dispose();t.dispose();r.dispose()},
  };
}
