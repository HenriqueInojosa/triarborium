/* d20 em 3D no estilo dos dados do v2 (pergaminho, contorno de tinta, números em vermelho-sangue
   e hachura nas faces na sombra). Gira de verdade e para com o resultado virado para a tela. */
import * as THREE from 'three';

const INK='#2b1d10',RED='#8a1f14';
/* números das 20 faces, na ordem dos triângulos do IcosahedronGeometry */
const NUMS=[20,8,14,2,12,4,18,10,16,6,1,13,7,19,9,17,3,15,5,11];

function atlas(){
  const cw=128,ch=112,cv=document.createElement('canvas');cv.width=cw*5;cv.height=ch*4;
  const g=cv.getContext('2d');
  g.fillStyle='#e9dbb8';g.fillRect(0,0,cv.width,cv.height);
  /* manchas suaves de pergaminho */
  for(let i=0;i<260;i++){const x=Math.random()*cv.width,y=Math.random()*cv.height,r=6+Math.random()*26;
    const gr=g.createRadialGradient(x,y,0,x,y,r);const a=Math.random()*.08;
    gr.addColorStop(0,`rgba(${Math.random()<.5?'150,110,60':'255,248,225'},${a})`);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)}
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
  vec2 p=gl_FragCoord.xy;float h1=step(.62,fract((p.x+p.y)/5.));float h2=step(.62,fract((p.x-p.y)/5.));
  float sh=1.-l;float hatch=h1*smoothstep(.35,.6,sh)+h2*smoothstep(.55,.8,sh);
  c=mix(c,vec3(.24,.15,.07),clamp(hatch,0.,1.)*.55);
  c+=glowC*glow*pow(max(dot(n,vec3(0,0,1)),0.),3.)*.35;
  gl_FragColor=vec4(c,1.);}`;

export function createDie(canvas){
  const W=canvas.width,H=canvas.height;
  const r=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
  r.setPixelRatio(1);r.setSize(W,H,false);
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,W/H,.1,50);cam.position.set(0,0,6.2);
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
    faces.push({n:NUMS[f],nrm,up});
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
  let rest=restFor(20),axis=new THREE.Vector3(1,.6,.3).normalize(),turns=5;
  const ease=x=>1-Math.pow(1-x,3);
  return {
    set(n,seed=Math.random()){rest=restFor(n);axis=new THREE.Vector3(Math.sin(seed*9)+.6,Math.cos(seed*7)+.4,Math.sin(seed*3)*.5).normalize();turns=4+seed*2},
    /* p: 0 → 1 ao longo do giro; depois disso o dado fica parado. glow: brilho do resultado */
    draw(p,glow=0){
      const k=Math.min(1,Math.max(0,p)),spin=(1-ease(k))*turns*Math.PI*2;
      const q=new THREE.Quaternion().setFromAxisAngle(axis,spin);die.quaternion.copy(q.multiply(rest));
      /* cai de cima e quica de leve ao parar */
      const drop=k<.55?(1-ease(k/.55))*3.2:Math.sin((k-.55)/.45*Math.PI)*.12;
      die.position.set(0,drop,0);const s=.6+.4*ease(Math.min(1,k*1.6));die.scale.setScalar(s);
      mat.uniforms.glow.value=glow;r.render(scene,cam);
    },
    dispose(){geo.dispose();mat.dispose();t.dispose();r.dispose()},
  };
}
