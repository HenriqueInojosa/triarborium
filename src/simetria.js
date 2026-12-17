/* Simetrias de rotação de um dado: as rotações que levam o sólido nele mesmo (mesma forma, só com as faces trocadas).
   Servem para o dado cair direto no número sorteado: a física decide em que face ele para e uma dessas rotações
   faz essa face ser a do resultado, sem mudar em nada a forma nem o movimento que aparecem na tela. */
import * as THREE from 'three';

const V3=THREE.Vector3;
const basis=(n,a)=>{const x=a.clone().sub(n.clone().multiplyScalar(a.dot(n))).normalize();return new THREE.Matrix4().makeBasis(x,n.clone().cross(x),n)};

/* faces: [{nrm, vs:[Vector3]}] — devolve todas as rotações do grupo do sólido */
export function rotationGroup(faces){
  const verts=[];for(const f of faces)for(const v of f.vs)if(!verts.some(w=>w.distanceToSquared(v)<1e-8))verts.push(v);
  const f0=faces[0],inv=basis(f0.nrm,f0.vs[0]).invert(),out=[];
  for(const f of faces)for(const v of f.vs){
    const M=basis(f.nrm,v).multiply(inv);
    if(verts.every(p=>{const q=p.clone().applyMatrix4(M);return verts.some(w=>w.distanceToSquared(q)<1e-5)}))out.push(new THREE.Quaternion().setFromRotationMatrix(M));
  }
  return out;
}
/* a face mais virada para a tela (+Z) com o dado na orientação q */
export function topFace(faces,q){let best=-2,fi=0;faces.forEach((f,i)=>{const z=f.nrm.clone().applyQuaternion(q).z;if(z>best){best=z;fi=i}});return fi}
/* entre as simetrias que levam a face do resultado (nr) para a face em que o dado parou (nl),
   escolhe a que deixa o número mais perto de "em pé" — assim o giro final é só um ajuste pequeno */
export function pickSym(group,nr,nl,qLanded,rest){
  let best=null,bd=9;
  for(const S of group){if(nr.clone().applyQuaternion(S).dot(nl)<.999)continue;const d=qLanded.clone().multiply(S).angleTo(rest);if(d<bd){bd=d;best=S}}
  return best||new THREE.Quaternion();
}
