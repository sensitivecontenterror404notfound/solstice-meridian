//Terrain mesh with baked biome colours,lake,gradient sky dome with sun
import*as THREE from '../vendor/three.module.min.js';import {WORLD,HALF,heightAt,groundColour,LAKE,fbm,VIADUCT} from './worldHeightfield.js';export function buildTerrain(){const SEG=185;const geo=new THREE.PlaneGeometry(WORLD,WORLD,SEG,SEG);geo.rotateX(-Math.PI/2);const pos=geo.attributes.position;const colours=new Float32Array(pos.count*3);for(let i=0;i<pos.count;i++){let x=pos.getX(i),z=pos.getZ(i);const jh=Math.sin(x*12.9898+z*78.233)*43758.5453;if(Math.hypot(x-150,z-60)>165&&!(Math.abs(x-150)<16&&z>60&&z<320)&&Math.abs(x)<1180&&Math.abs(z)<1180){x+=((jh-Math.floor(jh))-0.5)*7;z+=((jh*7%1)-0.5)*7;pos.setX(i,x);pos.setZ(i,z);}
const h=heightAt(x,z);pos.setY(i,h);const e=9;const slope=Math.min(1,Math.hypot(heightAt(x+e,z)-h,heightAt(x,z+e)-h)/e);const c=groundColour(x,z,h,slope);colours.set(c.map(v=>Math.pow(Math.max(0,v),2.2)),i*3);}
geo.setAttribute('color',new THREE.BufferAttribute(colours,3));const facet=geo.toNonIndexed();facet.computeVertexNormals();const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.92,metalness:0,flatShading:true});mat.onBeforeCompile=sh=>{sh.vertexShader='varying float vH; varying vec3 vWp;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vH = position.y; vWp = position;');sh.fragmentShader='varying float vH; varying vec3 vWp;\n'+sh.fragmentShader
.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float snowMask = smoothstep(62.0, 105.0, vH);
    totalEmissiveRadiance += vec3(0.35, 0.45, 0.72) * 0.35 * snowMask;
    float band = normal.y < 0.45 ? 0.0 : (normal.y < 0.78 ? 0.5 : 1.0); // 3-band facet ramp
    totalEmissiveRadiance += mix(vec3(0.16, 0.08, 0.30), vec3(0.20, 0.13, 0.04), band) * 0.55;`)
.replace('#include <fog_fragment>',`float fogFactor = smoothstep( fogNear, fogFar, vFogDepth )
    * exp( -max( vH - 35.0, 0.0 ) / 85.0 );
    fogFactor = floor(fogFactor * 4.0 + 0.5) / 4.0; // poster fog layers
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );`);};const mesh=new THREE.Mesh(facet,mat);mesh.receiveShadow=true;return mesh;}
export function buildLake(){const geo=new THREE.CircleGeometry(LAKE.r,48);geo.rotateX(-Math.PI/2);const mat=new THREE.MeshPhysicalMaterial({color:0x18b8c8,roughness:0.08,metalness:0.1,transparent:true,opacity:0.82,clearcoat:1,emissive:0x06424e,emissiveIntensity:0.5,});const m=new THREE.Mesh(geo,mat);m.position.set(LAKE.x,LAKE.y,LAKE.z);return m;}
export function buildSky(){const geo=new THREE.SphereGeometry(4200,24,14);const mat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms: {sunDir: {value:new THREE.Vector3(-0.78,0.20,-0.50).normalize()}},vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
   void main(){
    float h = clamp(vDir.y, -0.08, 1.0);
    vec3 horizon = vec3(1.0, 0.78, 0.58);
    vec3 mid     = vec3(0.45, 0.72, 0.98);
    vec3 zenith  = vec3(0.16, 0.42, 0.92); // bright WZ2 blue
    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.28, h));
    col = mix(col, zenith, smoothstep(0.25, 0.85, h));
    float s = max(dot(vDir, sunDir), 0.0);
    col += vec3(1.0, 0.62, 0.30) * pow(s, 18.0) * 0.55;   // warm halo
    col += vec3(1.0, 0.90, 0.72) * smoothstep(0.9993, 0.9997, s) * 2.4; // disc
    gl_FragColor = vec4(col, 1.0);
   }`,});return new THREE.Mesh(geo,mat);}
export function buildClouds(){const group=new THREE.Group();const mat=new THREE.MeshStandardMaterial({color:0xfff4e2,roughness:1,transparent:true,opacity:0.92,emissive:0xffc890,emissiveIntensity:0.85,flatShading:true,fog:false});let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};for(let i=0;i<26;i++){const cloud=new THREE.Group();const puffs=3+Math.floor(rnd()*4);for(let p=0;p<puffs;p++){const s=new THREE.Mesh(new THREE.IcosahedronGeometry(26+rnd()*44,0),mat); //low-poly faceted puffs
s.position.set(p*42-puffs*20,rnd()*14,rnd()*36-18);s.scale.set(1.35,0.42,1);s.rotation.y=rnd()*3;cloud.add(s);}
cloud.position.set(rnd()*3600-1800,330+rnd()*190,rnd()*3600-1800);group.add(cloud);}
return group;}

export function buildViaduct(){const g=new THREE.Group(),v=VIADUCT;const len=Math.hypot(v.x2-v.x1,v.z2-v.z1),cx=(v.x1+v.x2)/2,cz=(v.z1+v.z2)/2;const deck=new THREE.Mesh(new THREE.BoxGeometry(len,1.6,v.w*2),new THREE.MeshStandardMaterial({color:0x8d8578,roughness:.92,flatShading:true}));deck.position.set(cx,v.y-.8,cz);deck.castShadow=deck.receiveShadow=true;g.add(deck);const rail=new THREE.MeshStandardMaterial({color:0xf4c44e,roughness:.5,flatShading:true});for(const s of[-1,1]){const r=new THREE.Mesh(new THREE.BoxGeometry(len,.5,.5),rail);r.position.set(cx,v.y+.8,cz+s*(v.w-.4));g.add(r);}
for(let i=0;i<=8;i++){const x=v.x1+(v.x2-v.x1)*i/8;const pier=new THREE.Mesh(new THREE.CylinderGeometry(3.2,4.4,v.y,8),new THREE.MeshStandardMaterial({color:0x6b6357,roughness:.95,flatShading:true}));pier.position.set(x,v.y/2-1,cz);pier.castShadow=true;g.add(pier);}
return g;}
