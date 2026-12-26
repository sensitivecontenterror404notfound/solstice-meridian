//SOLSTICE MERIDIAN — open-world Kaldur. Light the five heliostats,wake
//exports:entry:scene,input,mission,camera,shot staging
import*as THREE from '../vendor/three.module.min.js';import {heightAt,biomeAt,HELIOSTATS,RING} from './worldHeightfield.js';import {buildTerrain,buildLake,buildSky,buildClouds,buildViaduct} from './terrainAndSky.js';import {buildVegetation,stepVegetation,buildWaterfalls,stepFalls,FALLS} from './vegetationAndFalls.js';import {buildHeliostat,buildSolsticeRing,buildSaltArch} from './heliostatLandmarks.js';import {createPlayer,setMode,stepPlayer,faceCanvas,setExpression,stepFace,setGaze} from './playerModes.js';import {buildHerd,stepHerd,buildEagles,stepEagles,buildKeepers,stepKeepers,buildCamp,pitchCamp,stepCamp,buildAimCurve,updateAimCurve,aimVelocity,buildArrows,looseArrow,stepArrows,buildNightSky,buildCritters,stepCritters,buildWeather,stepWeather} from './livingWorld.js';import {drawHud,buildTopoMap} from './hudMapAndCompass.js';import {buildVillage,stepVillage} from './countrysideVillage.js';
import {createExpeditionJournal} from './expeditionJournal.js';import {createExpansionHost} from './expansionHost.js';import {createMainMenu} from './mainMenu.js';import {createSplitScreen} from './splitScreen.js';import {createWeaponSystem} from './weapons.js';import {createLivingScenes} from './livingScenes.js';import {applyPose} from './characterAnatomy.js';const params=new URLSearchParams(location.search);const stageName=params.get('stage')||'';const shot=Number(params.get('shot')||0)||(stageName?99:0);const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:Boolean(shot)});renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();const d=document.createElement('div');d.textContent='Graphics context lost — please reload the expedition.';d.style.cssText='position:fixed;inset:auto 16px 16px 16px;z-index:9;background:rgba(20,16,40,.92);color:#ffe9b0;border:2px solid #f4c44e;border-radius:12px;padding:12px 16px;font:700 16px Georgia,serif;text-align:center';document.body.appendChild(d);});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1.12;renderer.outputColorSpace=THREE.SRGBColorSpace;document.body.appendChild(renderer.domElement);const scene=new THREE.Scene();scene.fog=new THREE.Fog(0xcfe6f4,420,2100);const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,0.5,9000);const sun=new THREE.DirectionalLight(0xffe3b0,2.2);sun.position.set(-1400,380,-900);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-60;sun.shadow.camera.right=60;sun.shadow.camera.top=60;sun.shadow.camera.bottom=-60;sun.shadow.camera.near=200;sun.shadow.camera.far=3200;sun.shadow.bias=-0.0002;sun.shadow.normalBias=0.55;scene.add(sun,sun.target);scene.add(new THREE.HemisphereLight(0xbfe3ff,0x8a6ec9,1.1));const heroFill=new THREE.DirectionalLight(0xffb873,0.35);const goldRim=new THREE.DirectionalLight(0xffc46b,0.6);scene.add(heroFill,heroFill.target,goldRim,goldRim.target);heroFill.layers.set(1);goldRim.layers.set(1);try{const pmrem=new THREE.PMREMGenerator(renderer);const envScene=new THREE.Scene();const envSky=new THREE.Mesh(new THREE.SphereGeometry(50,16,12),new THREE.MeshBasicMaterial({side:THREE.BackSide,color:new THREE.Color(0.55,0.75,1.0)}));envScene.add(envSky);const envGround=new THREE.Mesh(new THREE.CircleGeometry(48,24),new THREE.MeshBasicMaterial({color:new THREE.Color(0.45,0.34,0.2)}));envGround.rotation.x=-Math.PI/2;envGround.position.y=-4;envScene.add(envGround);const envSun=new THREE.Mesh(new THREE.SphereGeometry(6,12,10),new THREE.MeshBasicMaterial({color:new THREE.Color(5,3.6,2.0)}));envSun.position.set(-28,20,-18);envScene.add(envSun);scene.environment=pmrem.fromScene(envScene,0.06).texture;if('environmentIntensity' in scene)scene.environmentIntensity=0.38;pmrem.dispose();}catch(e){}
scene.add(buildSky());scene.add(buildTerrain());scene.add(buildLake());const clouds=buildClouds();scene.add(clouds);scene.add(buildViaduct());scene.add(buildVegetation());scene.add(buildWaterfalls());scene.add(buildSaltArch());const ring=buildSolsticeRing();scene.add(ring);const sites=HELIOSTATS.map(site=>{const built=buildHeliostat(site);scene.add(built.group,built.beam);return {site,...built};});const player=createPlayer(scene);const journal=createExpeditionJournal({biomeAt,silent:Boolean(shot),canOpen:()=>!title,onOpen:()=>{showMap=false;showInv=false;for(const k in keys)keys[k]=false;}});for(const r of Object.values(player.rigs)) r.traverse(o=>o.layers.enable(1));const herd=buildHerd(scene);const eagles=buildEagles(scene);const keepers=buildKeepers(scene);const camp=buildCamp(scene);const aim=buildAimCurve(scene);const arrows=buildArrows(scene);const nightSky=buildNightSky(scene);const critters=buildCritters(scene);const weather=buildWeather(scene);const village=buildVillage(scene);Object.assign(player.state,{sol:120,arrows:12,herbs:0,hunted:0,bowUpgraded:false,hp:100,stamina:100,xp:35,lvl:3,slot:0,stance:'stand',noiseRadius:1});const seenMat=new Set();scene.traverse(o=>{const mats=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];for(const m of mats){if(!m.isMeshStandardMaterial||seenMat.has(m)) continue;seenMat.add(m);if(m.roughness>=0.99)m.roughness=0.9;m.metalness=Math.min(m.metalness||0,0.45);if(m.color&&!m.vertexColors)m.color.offsetHSL(0,0.045,0);m.envMapIntensity=0.4;m.needsUpdate=true;}});const contactBlob=new THREE.Mesh(new THREE.CircleGeometry(1,24),new THREE.MeshBasicMaterial({color:0x14100c,transparent:true,opacity:0.32,depthWrite:false}));contactBlob.rotation.x=-Math.PI/2;contactBlob.renderOrder=1;scene.add(contactBlob);const hud=document.getElementById('hud');const hctx=hud.getContext('2d');function sizeHud(){hud.width=innerWidth*devicePixelRatio;hud.height=innerHeight*devicePixelRatio;hctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);}
sizeHud();buildTopoMap();const TRAIL_N=70;function makeTrail(color){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(TRAIL_N*3),3));const line=new THREE.Line(geo,new THREE.LineBasicMaterial({color,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));line.frustumCulled=false;line.visible=false;scene.add(line);return line;}
const trailL=makeTrail(0x53e9ff),trailR=makeTrail(0xfff7d6);function pushTrail(line,v){const a=line.geometry.attributes.position.array;a.copyWithin(3,0,(TRAIL_N-1)*3);a[0]=v.x;a[1]=v.y;a[2]=v.z;line.geometry.attributes.position.needsUpdate=true;}
function seedTrail(line,from,back){const a=line.geometry.attributes.position.array;for(let i=0;i<TRAIL_N;i++){a[i*3]=from.x+back.x*i*1.6;a[i*3+1]=from.y+back.y*i*1.6+Math.sin(i*0.35)*0.8;a[i*3+2]=from.z+back.z*i*1.6;}
line.geometry.attributes.position.needsUpdate=true;}
const dustCanvas=document.createElement('canvas');dustCanvas.width=dustCanvas.height=128;
{const x=dustCanvas.getContext('2d');const grad=x.createRadialGradient(64,64,4,64,64,62);grad.addColorStop(0,'rgba(255,255,255,0.85)');grad.addColorStop(0.45,'rgba(255,255,255,0.38)');grad.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=grad;x.fillRect(0,0,128,128);}
const dustTexture=new THREE.CanvasTexture(dustCanvas);const DUST_N=90,dustPool=[];for(let i=0;i<DUST_N;i++){const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:dustTexture,color:0xd9a066,transparent:true,opacity:0,depthWrite:false}));sp.visible=false;scene.add(sp);dustPool.push({sp,vel:new THREE.Vector3(),life:0,maxLife:1});}
let dustHead=0;const BIOME_DUST={salt:0xbfe8e2,dune:0xe8b96a,steppe:0x9ab86a,canyon:0xc97852,alpine:0xd8e8f8};function spawnDust(origin,back,spread=1){for(let k=0;k<3;k++){const d=dustPool[dustHead];dustHead=(dustHead+1)%DUST_N;d.sp.position.set(origin.x+(dustRnd()-0.5)*3.4,origin.y+0.7+dustRnd()*1.3,origin.z+(dustRnd()-0.5)*3.4);d.vel.set(back.x*(7+dustRnd()*8)*spread+(dustRnd()-0.5)*3,1.8+dustRnd()*2.8,back.z*(7+dustRnd()*8)*spread+(dustRnd()-0.5)*3);d.maxLife=d.life=1.5+dustRnd()*0.9;d.sp.material.color.setHex(BIOME_DUST[biomeAt(origin.x,origin.z).id]||0xd9a066);d.sp.visible=true;}}
function stepDust(dt){for(const d of dustPool){if(d.life<=0){d.sp.visible=false;continue;}
d.life-=dt;const f=1-d.life/d.maxLife;d.sp.position.addScaledVector(d.vel,dt);d.vel.multiplyScalar(1-dt*0.9);d.vel.y+=0.55*dt;const size=2.6+f*10.5;d.sp.scale.set(size,size*0.72,1);d.sp.material.opacity=0.46*Math.sin(Math.min(1,f*1.15)*Math.PI);}}
let dustSeed=4242;const dustRnd=()=>{dustSeed=(dustSeed*48271)%2147483647;return dustSeed/2147483647;};
const chevrons=[];for(let i=0;i<12;i++){const ch=new THREE.Mesh(new THREE.ConeGeometry(2.2,5.5,4),new THREE.MeshBasicMaterial({color:0xf4c44e,transparent:true,opacity:0.85,fog:false}));ch.rotation.x=Math.PI/2;scene.add(ch);chevrons.push(ch);}
const interactRing=new THREE.Mesh(new THREE.RingGeometry(9.5,11,48),new THREE.MeshBasicMaterial({color:0xf4c44e,transparent:true,opacity:0.8,side:THREE.DoubleSide,depthWrite:false,fog:false}));interactRing.rotation.x=-Math.PI/2;scene.add(interactRing);const keys={};let expansion=null,menu=null,split=null,weapons=null,weapons2=null,living=null,erasingSave=false;let camYaw=0.10, // behind the spawn, looking north through the gate
camPitch=0.34,camDist=26,camDistTarget=26,camLook=7,camHeight=3,camSide=0,dragging=false,lastX=0,lastY=0,lastDragAt=0;const camSmooth=new THREE.Vector3(0,-999,0);let showMap=false,showInv=false,toast='',toastUntil=0,simMs=0,phaseT=0,saveT=0;let title=!shot;const titleEl=document.getElementById('title');if(shot) titleEl.style.display='none';function startExpedition(){if(menu)menu.close();if(!title){if(menu)menu.startTutorial();return;}title=false;titleEl.style.display='none';if(menu){camera.fov=menu.options.fov;camera.updateProjectionMatrix();menu.startTutorial();}say('MERIDIAN VALE — gate guards ahead · F1 Field Guide',5600);}
document.getElementById('start').addEventListener('click',startExpedition);addEventListener('keydown',e=>{
if(e.code==='Tab')e.preventDefault();
if(e.code==='F2'){e.preventDefault();if(!title)toggleSplit(e.shiftKey);return;}
if(split&&split.active&&weapons2){if(e.code==='NumpadDecimal'){weapons2.cycle(1);return;}if(e.code==='NumpadMultiply'){weapons2.setAiming(!weapons2.aiming,null);return;}if(e.code==='NumpadSubtract'){if(e.shiftKey)weapons2.reload(performance.now());else weapons2.fire(performance.now());return;}}
if(title&&e.code==='Enter'){startExpedition();return;}
if(menu&&menu.isOpen()){if(e.code==='Escape')menu.escape();else if(e.code==='F1'){e.preventDefault();if(menu.view==='guide')menu.close();else menu.showGuide(menu.view==='main'?'main':'pause');}return;}
if(title)return;
if(menu)menu.noteKey(e.code);
if(e.code==='F1'){e.preventDefault();if(menu)menu.showGuide('game');return;}
if(e.code==='Escape'){if(expansion&&expansion.ui.isOpen()){expansion.ui.close();return;}if(showMap||showInv||journal.isOpen()){showMap=false;showInv=false;journal.close();return;}if(menu)menu.openPause();return;}
if(e.code==='KeyP'&&!(expansion&&expansion.ui.isOpen())&&!journal.isOpen()){if(menu)menu.openPause();return;}
if(expansion&&expansion.ui.isOpen())return;
if(['BracketLeft','Minus','BracketRight','Equal'].includes(e.code)){if(weapons&&weapons.aiming&&weapons.equipped().family==='scoped'){weapons.cycleZoom(camera);return;}const f=(e.code==='BracketLeft'||e.code==='Minus')?0.82:1.22;camDistTarget=Math.max(4.5,Math.min(90,camDistTarget*f));if(menu){menu.options.camDist=camDistTarget;menu.saveOptions();}return;}
if((e.code==='ShiftLeft'||e.code==='ShiftRight'||e.code==='Space')&&player.state.stance&&player.state.stance!=='stand')setStance('stand',true);
keys[e.code]=true;
if(e.repeat)return;
if(e.code==='KeyM'){showMap=!showMap;if(showMap){showInv=false;journal.close();}return;}
if(e.code==='KeyI'){showInv=!showInv;if(showInv){showMap=false;journal.close();}return;}
if(journal.isOpen()||showInv)return;if(expansion&&!['KeyM','KeyI','KeyJ','Tab'].includes(e.code)&&expansion.key(e.code))return;
const resetPose=()=>{player.state.pose='stand';player.state.hidden=false;};
if(e.code==='Digit1'){setMode(player,'walk');resetPose();}
if(e.code==='Digit2'){setMode(player,'glide');resetPose();}
if(e.code==='Digit3'){setMode(player,'rover');resetPose();}
if(e.code==='Tab'){const order=['walk','glide','rover'];setMode(player,order[(order.indexOf(player.state.mode)+1)%3]);resetPose();}
if(e.code.startsWith('Digit')&&+e.code.slice(5)>=4&&+e.code.slice(5)<=7){player.state.slot=+e.code.slice(5)-4;
if(player.state.slot===0)toggleBow();
else if(player.state.slot===1&&flags.beerBard){player.state.buff=Math.max(player.state.buff,90);say('Golden Ale — warm courage');}
else if(player.state.slot===2&&player.state.venison>0){player.state.venison-=1;player.state.hp=Math.min(100,player.state.hp+30);say('Venison eaten — +30 HP');}
else if(player.state.slot===3){showMap=!showMap;if(showMap){showInv=false;journal.close();}}}
if(e.code==='KeyE')tryActivate();
if(e.code==='KeyC')toggleCamp();
if(e.code==='KeyF')cookStew();
if(e.code==='KeyT')sleepPhase();
if(e.code==='KeyX')toggleCrouch();
if(e.code==='KeyZ')toggleProne();
if(e.code==='Backquote'&&weapons){weapons.cycle(e.shiftKey?-1:1);return;}
if(e.code==='Backslash'&&weapons){weapons.togglePanel();return;}
if(e.code==='KeyB'&&weapons&&weapons.equipped().family!=='bow'){weapons.setAiming(!weapons.aiming,camera);return;}
if(e.code==='KeyB')toggleBow();
if(e.code==='KeyQ'&&e.shiftKey&&weapons){weapons.reload(performance.now());return;}
if(e.code==='KeyQ'&&weapons&&weapons.aiming&&weapons.equipped().family!=='bow'){const r=weapons.fire(performance.now());if(r.ok&&r.hitDistance!=null)say(`Hit ${r.hitName} at ${r.hitDistance} m — ${r.damage} damage`,1800);return;}
if(e.code==='KeyQ')shootArrow();
if(e.code==='KeyR')rescue();
});
addEventListener('keyup',e=>{keys[e.code]=false;});
const clearInput=()=>{for(const k in keys)keys[k]=false;dragging=false;};
addEventListener('blur',clearInput);
addEventListener('pointercancel',()=>{dragging=false;});
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInput();saveGame();}});
addEventListener('beforeunload',()=>saveGame());renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;});addEventListener('pointerup',()=>{dragging=false;});addEventListener('pointermove',e=>{if(!dragging) return;const sens=menu?menu.options.sensitivity:1,invY=menu&&menu.options.invertY?-1:1;lastDragAt=performance.now();camYaw-=(e.clientX-lastX)*0.005*sens;camPitch=Math.max(0.04,Math.min(1.25,camPitch+(e.clientY-lastY)*0.004*sens*invY));lastX=e.clientX;lastY=e.clientY;});addEventListener('wheel',e=>{if(menu&&menu.isOpen())return;if(e.target&&e.target.closest&&e.target.closest('#game-menu'))return;camDistTarget=Math.max(4.5,Math.min(90,camDistTarget+e.deltaY*0.045));if(menu){menu.options.camDist=camDistTarget;menu.saveOptions();}});addEventListener('resize',()=>{if(!(split&&split.active)){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();}renderer.setSize(innerWidth,innerHeight);sizeHud();if(split)split.layoutHud();});function litCount(){return HELIOSTATS.filter(s=>s.active).length;}

// ---- touch controls (polish 2026-12-25): virtual joystick + action
// buttons for coarse pointers. They drive the same key state / keydown
// handlers as the keyboard, so riding, interacting and the guide behave
// identically; camera orbit stays drag-on-canvas. Hidden in screenshot
// staging, menus and panels. ?touch=1 forces it on for QA.
const touchEl=document.createElement('div');
touchEl.id='touch-controls';
touchEl.style.cssText='position:fixed;inset:0;z-index:6;pointer-events:none;display:none;font-family:system-ui,sans-serif';
touchEl.innerHTML=`
<div id="tc-stick" style="position:absolute;left:22px;bottom:26px;width:124px;height:124px;border-radius:50%;background:rgba(11,15,26,.45);border:2px solid rgba(244,196,78,.75);pointer-events:auto;touch-action:none">
<div id="tc-knob" style="position:absolute;left:37px;top:37px;width:50px;height:50px;border-radius:50%;background:rgba(244,196,78,.85);border:2px solid #241a10"></div></div>
<div style="position:absolute;right:18px;bottom:26px;display:grid;grid-template-columns:58px 58px;gap:10px;pointer-events:auto">
<button data-key="KeyE" style="width:58px;height:58px;border-radius:50%;background:rgba(244,196,78,.92);border:2px solid #241a10;font:800 15px system-ui;color:#241a10;touch-action:none">E</button>
<button data-key="Space" style="width:58px;height:58px;border-radius:50%;background:rgba(11,15,26,.55);border:2px solid rgba(244,196,78,.75);font:800 11px system-ui;color:#fff;touch-action:none">JUMP</button>
<button data-key="KeyH" style="width:58px;height:58px;border-radius:50%;background:rgba(11,15,26,.55);border:2px solid rgba(244,196,78,.75);font:800 11px system-ui;color:#fff;touch-action:none">CALL</button>
<button data-key="F1" style="width:58px;height:58px;border-radius:50%;background:rgba(11,15,26,.55);border:2px solid rgba(244,196,78,.75);font:800 11px system-ui;color:#fff;touch-action:none">GUIDE</button>
</div>`;
document.body.appendChild(touchEl);
const touchWanted=params.has('touch')||(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
const pressKey=(code,down)=>{keys[code]=down;dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}));};
touchEl.querySelectorAll('button[data-key]').forEach(btn=>{
const code=btn.dataset.key;
btn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();pressKey(code,true);});
const release=e=>{e.preventDefault();keys[code]=false;};
btn.addEventListener('pointerup',release);btn.addEventListener('pointercancel',release);btn.addEventListener('pointerleave',release);});
{const stick=touchEl.querySelector('#tc-stick'),knob=touchEl.querySelector('#tc-knob');let stickId=null;
const setStick=(dx,dy)=>{knob.style.transform=`translate(${dx*34}px,${dy*34}px)`;
keys.KeyW=dy<-0.35;keys.KeyS=dy>0.35;keys.KeyA=dx<-0.35;keys.KeyD=dx>0.35;
keys.ShiftLeft=Math.hypot(dx,dy)>0.92;};
const endStick=()=>{stickId=null;setStick(0,0);keys.ShiftLeft=false;};
stick.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();stickId=e.pointerId;try{stick.setPointerCapture(e.pointerId);}catch(_){}});
stick.addEventListener('pointermove',e=>{if(e.pointerId!==stickId)return;const r=stick.getBoundingClientRect();
let dx=(e.clientX-(r.left+r.width/2))/(r.width/2),dy=(e.clientY-(r.top+r.height/2))/(r.height/2);
const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m;}setStick(dx,dy);});
stick.addEventListener('pointerup',endStick);stick.addEventListener('pointercancel',endStick);}
function updateTouchVisibility(){const show=touchWanted&&!shot&&!title&&!(menu&&menu.isOpen())&&!journal.isOpen()&&!(expansion&&expansion.ui.isOpen());
touchEl.style.display=show?'block':'none';}

expansion=createExpansionHost({scene,player,keys,shot,params,say,gainXp,spendSol:spend,setPhase:(i,a)=>applyPhase(i,a),saveGame,getCamYaw:()=>camYaw});
split=createSplitScreen({scene,renderer,camera,p1Pos:()=>player.state.pos});
weapons=createWeaponSystem({scene,getPlayer:()=>player,getCamYaw:()=>camYaw,say,spendSol:spend,label:'P1'});
weapons2=createWeaponSystem({scene,getPlayer:()=>split.player2,getCamYaw:()=>split.debug.yaw,say,spendSol:spend,label:'P2'});
living=createLivingScenes({scene,getPlayerPos:()=>player.state.pos,getHour:()=>expansion&&expansion.calendar?expansion.calendar.hour:10,say});
function toggleSplit(ownPurse){if(!split)return;const finish=()=>{try{const hudEl=document.getElementById('hud');if(hudEl)hudEl.style.clipPath=split.active?(split.orientation==='horizontal'?'inset(0 0 50% 0)':'inset(0 50% 0 0)'):'';renderer.setPixelRatio(Math.min(devicePixelRatio||1,split.active?1:2)*((menu&&menu.options.resScale)||1));renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();if(menu&&menu.refreshHint)menu.refreshHint();}catch(e){}};if(split.active){split.drop();camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();say('Player 2 dropped out — solo expedition',2600);finish();}else{split.setOrientation(menu?menu.options.splitOrientation:'vertical');split.join({sharedPurse:!ownPurse,spawnNear:player.state});say(ownPurse?'Player 2 joined — own purse. Arrows move, numpad camera':'Player 2 joined — shared purse. Arrows move, numpad camera',3600);finish();}}
menu=createMainMenu({renderer,scene,camera,shot,onToggleSplit:()=>toggleSplit(false),isSplitActive:()=>!!(split&&split.active),onSplitOrientation:o=>{if(split)split.setOrientation(o);},hasSave:()=>{try{return localStorage.getItem('solstice-meridian')!=null;}catch{return false;}},onContinue:()=>startExpedition(),onNewGame:()=>{erasingSave=true;try{localStorage.removeItem('solstice-meridian');sessionStorage.setItem('solstice-autostart','1');}catch{}location.reload();},onSaveNow:()=>saveGame(),getObjective:()=>{const o=expansion&&expansion.objective();return o||questView().lines[0].replace('★ ','');}});
if(!shot){camDist=camDistTarget=Math.max(4.5,Math.min(90,menu.options.camDist||26));titleEl.style.display='none';menu.showMain();try{if(sessionStorage.getItem('solstice-autostart')){sessionStorage.removeItem('solstice-autostart');startExpedition();}}catch{}}
function nearestSite(){let best=null,bd=1e9;for(const s of HELIOSTATS){const d=Math.hypot(s.x-player.state.pos.x,s.z-player.state.pos.z);if(d<bd){bd=d;best=s;}}
return {site:best,dist:bd};}
function lightSite(site,opts={}){site.active=true;const built=sites[HELIOSTATS.indexOf(site)];built.beam.visible=true;built.group.userData.orb.material.emissiveIntensity=2.6;built.group.userData.mirrorMat.emissiveIntensity=2.2;if(opts.silent)return;gainXp(40);toast=litCount()>=5?'THE SOLSTICE RING AWAKENS':`HELIOSTAT LIT — ${litCount()} / 5`;toastUntil=simMs+4200;}
const flags={guard:false,traded:false,sleptInn:false,beerBard:false,sold:0,antlerSmith:false,roast:false,arrowsBought:false,chest:false};const MAIN_QUEST=[['Report to the Vale gate guards',()=>flags.guard],['Light a heliostat (1 / 5)',()=>litCount()>=1],['Hunt Solstice Stags',()=>player.state.hunted>=1],['Trade at the farmers market',()=>flags.traded],['Light all five heliostats',()=>litCount()>=5],];const SIDE_TASKS=[{name: 'An antler for Haldor',hint: 'Bring a golden antler to the smith',reward:45,done:()=>flags.antlerSmith},{name: 'A beer for Bard Lio',hint: 'Drink at the Golden Flagon',reward:25,done:()=>flags.beerBard},{name: 'A night at the Meridian Inn',hint: 'Rent a classic room (25 SOL)',reward:35,done:()=>flags.sleptInn},{name: 'Feed the market',hint: 'Sell 2 venison at the stalls',reward:40,done:()=>flags.sold>=2},{name: 'Roast for the gate guard',hint: 'Eat roast at the Golden Flagon',reward:30,done:()=>flags.roast},{name: 'Restock the quiver',hint: 'Buy arrows at the market',reward:20,done:()=>flags.arrowsBought},];let sideIndex=-1;const sideDone=new Set();let drinkUntil=0,drinkHold=false;function gainXp(n){const s=player.state;s.xp+=n;while(s.xp>=s.lvl*100){s.xp-=s.lvl*100;s.lvl+=1;s.hp=100;say(`LEVEL UP — LVL ${s.lvl}`);}}
function say(text,ms=4200){if(shot)return;toast=text;toastUntil=simMs+ms;}
function spend(cost,what){const s=player.state;if(s.sol<cost){say(`Not enough SOL for ${what} — hunt and sell at the market`);return false;}
s.sol-=cost;return true;}
function attachTankard(){//right-hand grip socket:handle inside curled glove fingers
const wrist=player.rigs.walk.userData.humanoid.wrists.R;wrist.add(village.heroTankard);village.heroTankard.position.set(-0.17,-0.30,0.03);village.heroTankard.rotation.set(-0.3,0,0.06);village.heroTankard.visible=true;}
const TRAVEL=[{name: 'Meridian Vale',x:150,z:132},...HELIOSTATS.map(s=>({name:biomeAt(s.x,s.z).name,x:s.x+18,z:s.z+18}))];let travelCooldownUntil=0;
function fastTravel(fromIdx){if(performance.now()<travelCooldownUntil){say('The signpost still hums — wait a breath, surveyor');return;}travelCooldownUntil=performance.now()+2500;const dest=TRAVEL[(fromIdx+1)%TRAVEL.length],s=player.state;s.pos.set(dest.x,heightAt(dest.x,dest.z),dest.z);s.vel.set(0,0,0);s.vy=0;say(`FAST TRAVEL — ${dest.name}`,4200);}
function nearTravel(){//heliostat signposts (village one is a village spot)
const s=player.state;for(let i=0;i<HELIOSTATS.length;i++){const site=HELIOSTATS[i];if(Math.hypot(s.pos.x-(site.x+14),s.pos.z-(site.z+14))<7.5) return i+1;}
return-1;}
function villageAction(id){const s=player.state;if(id==='inn'){if(!spend(25,'a room')) return;s.buff=300;s.hp=100;s.stamina=100;flags.sleptInn=true;gainXp(15);applyPhase(0,false);setExpression(player,'warm');say('BRICKHOUSE INN — feather bed, firelight, dawn. Rested: speed buff');}else if(id==='roast'){if(!spend(18,'roast')) return;s.buff=Math.max(s.buff,200);s.hp=Math.min(100,s.hp+35);gainXp(12);setExpression(player,'warm');say('HARVESTER FLAGON ROAST — hot, spiced, glorious. Buff up');}else if(id==='beer'){if(!spend(10,'ale')) return;flags.beerBard=true;s.buff=Math.max(s.buff,90);s.stamina=100;gainXp(10);setExpression(player,'exhilarated');attachTankard();drinkUntil=simMs+2600;say('GOLDEN ALE — to the Ring! (Bard Lio approves)');}else if(id==='smith'){if(sideIndex===0&&s.antlers>0&&!flags.antlerSmith){s.antlers-=1;flags.antlerSmith=true;say('HALDOR: “A golden antler! The board will pay you.”');return;}
if(s.bowUpgraded){say('HALDOR: “That bow sings already, surveyor.”');return;}
if(!spend(40,'the reforge')) return;s.bowUpgraded=true;say('SUNFORGE — sun-bow reforged: arrows fly faster');}else if(id==='market'){let earned=0;if(s.venison>0){earned+=s.venison*14;flags.sold+=s.venison;s.venison=0;}
if(s.antlers>0){earned+=s.antlers*30;s.antlers=0;}
s.sol+=earned;if(earned>0)flags.traded=true;let note=earned?`Sold goods +${earned} SOL`:'Nothing to sell — hunt stags first';
if(!earned&&s.sol<15&&s.arrows<6){s.arrows+=6;note='Talia slips you 6 arrows — pay it forward';}if(s.arrows<18&&s.sol>=15){s.sol-=15;s.arrows+=12;flags.arrowsBought=true;gainXp(8);note+=' · bought 12 arrows −15 SOL';}
say(`MARKET — ${note}`);}else if(id==='travel'){fastTravel(0);}else if(id==='quests'){if(sideIndex>=0&&SIDE_TASKS[sideIndex].done()&&!sideDone.has(sideIndex)){sideDone.add(sideIndex);s.sol+=SIDE_TASKS[sideIndex].reward;gainXp(50);say(`SIDE TASK DONE — ${SIDE_TASKS[sideIndex].name} +${SIDE_TASKS[sideIndex].reward} SOL`);sideIndex=-1;return;}
const next=SIDE_TASKS.findIndex((t,i)=>!sideDone.has(i)&&i!==sideIndex);if(next<0){say('QUEST BOARD — all side tasks complete. the Vale thanks you');return;}
sideIndex=next;say(`SIDE TASK — ${SIDE_TASKS[next].name}: ${SIDE_TASKS[next].hint} (${SIDE_TASKS[next].reward} SOL)`,5200);}}
function nearestVillage(){const s=player.state;let best=null,bd=12;for(const spot of village.spots){const d=Math.hypot(spot.x-s.pos.x,spot.z-s.pos.z);if(d<bd){bd=d;best={kind: 'spot',spot,dist:d};}}
for(const npc of village.npcs){const wp=npc.mesh.getWorldPosition(new THREE.Vector3());const d=Math.hypot(wp.x-s.pos.x,wp.z-s.pos.z);if(d<bd){bd=d;best={kind: 'npc',npc,dist:d};}}
return best;}
let stageQuest=null,stageTarget=null;
function questTarget(){if(stageTarget)return stageTarget;const s=player.state;
const stage=MAIN_QUEST.findIndex(([,done])=>!done());
if(stage===0)return{x:150,z:130,label:'Vale gate guards'};
if(stage===1||stage===4){const n=HELIOSTATS.find(x=>!x.active);return n?{x:n.x,z:n.z,label:'heliostat'}:null;}
if(stage===3)return{x:150,z:60,label:'farmers market'};
return null;}
function questView(){const s=player.state;
if(stageQuest)return{title:stageQuest.title||'ACTIVE QUESTS',wallet:`${s.sol} SOL`,lines:stageQuest.lines};
const stage=MAIN_QUEST.findIndex(([,done])=>!done());
const t=questTarget();
const dist=t?` · ${Math.round(Math.hypot(t.x-s.pos.x,t.z-s.pos.z))} m`:'';
const lines=[stage<0?'★ Main mission complete':`★ ${MAIN_QUEST[stage][0]}${dist}`];
if(sideIndex>=0)lines.push(`◆ ${SIDE_TASKS[sideIndex].name} · ${SIDE_TASKS[sideIndex].reward} SOL`);
else if(stage===0)lines.push('◆ Courier board: Gate Report · 40 SOL');
else if(sideDone.size<SIDE_TASKS.length)lines.push('◆ Side tasks: Vale quest board');
else lines.push('✓ All side tasks complete');
lines.push('📖 F1 · Field Guide — first day & mysteries');
return{title:'ACTIVE QUESTS',wallet:`${s.sol} SOL`,lines};}
function resolveInteraction(){
const s=player.state;
const expFound=expansion?expansion.interact():null;if(expFound&&expFound.dist<16)return expFound;
if(s.mode==='glide')return null;
const cp=FALLS[0].chestPos;
if(!flags.chest&&s.mode==='walk'&&Math.hypot(cp.x-s.pos.x,cp.z-s.pos.z)<9)
return {label:'E — open the Meridian Falls chest',action:()=>{
flags.chest=true;s.sol+=120;gainXp(40);setExpression(player,'exhilarated');
say('MERIDIAN FALLS CHEST — +120 SOL from the Silverveil cave');}};
const nearV=s.mode==='walk'?nearestVillage():null;
if(nearV){
if(nearV.kind==='spot')return {
label:nearV.spot.id==='travel'?`E — Fast travel to ${TRAVEL[1].name}`:nearV.spot.label,
action:()=>villageAction(nearV.spot.id)};
const npc=nearV.npc;
return {label:`E — talk to ${npc.name} · ${npc.role}`,action:()=>{
if(npc.role==='Gate Guard'){flags.guard=true;if(s.buff>0)flags.roast=true;}
say(`${npc.name} · ${npc.role}: “${npc.lines[npc.line%npc.lines.length]}”`,5400);
npc.line+=1;setExpression(player,'warm');}};}
const travelIdx=nearTravel();
if(travelIdx>0&&s.mode==='walk')return {
label:`E — Fast travel to ${TRAVEL[(travelIdx+1)%TRAVEL.length].name}`,
action:()=>fastTravel(travelIdx)};
const {keeper,dist:kd}=nearestKeeper();
if(keeper&&kd<15)return {label:`Press E — talk to ${keeper.name}`,action:()=>{
toast=`${keeper.name}: “${keeper.lines[keeper.line%keeper.lines.length]}”`;
keeper.line+=1;toastUntil=simMs+5200;setExpression(player,'warm');}};
const {site,dist}=nearestSite();
if(site&&!site.active&&dist<46)return {
label:'Press E — light this heliostat',action:()=>lightSite(site)};
return null;
}
function tryActivate(){
if(player.state.mode==='glide'){say('Land first, surveyor');return;}
const found=resolveInteraction();
if(found)found.action();
}
const PHASES=[{name: 'DAWN',sun:0xffe3b0,sunI:2.2,sunY:380,hemiI:1.1,fog:0xbfe0f2,exposure:1.12,night:false},{name: 'DAY',sun:0xfff2dc,sunI:2.4,sunY:950,hemiI:1.25,fog:0xc4e8f7,exposure:1.1,night:false},{name: 'DUSK',sun:0xff9a4a,sunI:1.9,sunY:190,hemiI:0.85,fog:0xf2c4d8,exposure:1.14,night:false},{name: 'AURORA NIGHT',sun:0x8fb4ff,sunI:0.8,sunY:700,hemiI:0.6,fog:0x44548f,exposure:1.08,night:true},];let phaseIndex=0;const hemi=scene.children.find(c=>c.isHemisphereLight);function applyPhase(i,announce=true){phaseIndex=((i%4)+4)%4;const ph=PHASES[phaseIndex];sun.color.setHex(ph.sun);sun.intensity=ph.sunI;heroFill.intensity=phaseIndex===2?0.8:phaseIndex===3?0.7:0.35;goldRim.intensity=phaseIndex===2?1.2:phaseIndex===3?1.1:0.6;if(hemi) hemi.intensity=ph.hemiI;scene.fog.color.setHex(ph.fog);renderer.toneMappingExposure=ph.exposure;nightSky.group.visible=ph.night;if(announce){toast=ph.name;toastUntil=simMs+3200;}}
function nearCamp(dist=16){return camp.pitched&&Math.hypot(player.state.pos.x-camp.pos.x,player.state.pos.z-camp.pos.z)<dist;}
function toggleCamp(){const s=player.state;if(s.mode!=='walk') return;if(camp.pitched&&nearCamp(20)){camp.pitched=false;camp.group.visible=false;if(s.pose==='sit') s.pose='stand';toast='CAMP PACKED';toastUntil=simMs+2600;}else {const sl=Math.abs(heightAt(s.pos.x+3,s.pos.z)-heightAt(s.pos.x-3,s.pos.z))+
Math.abs(heightAt(s.pos.x,s.pos.z+3)-heightAt(s.pos.x,s.pos.z-3));
if(sl>3.4||s.pos.y<4.2||Math.hypot(s.pos.x-150,s.pos.z-60)<92){
toast='Cannot pitch camp here — flat dry ground outside the Vale';toastUntil=simMs+2800;return;}
pitchCamp(camp,s.pos,s.heading);s.pose='sit';setExpression(player,'warm');toast='CAMP PITCHED — F cook · T sleep';toastUntil=simMs+3600;}}
const RECIPES=[{name: 'VENISON STEW',need: 'venison',buff:150,note: 'warm belly, faster feet'},{name: 'STEPPE HERB TEA',need:null,buff:90,note: 'calm hands, clear eyes'},{name: 'GOLDEN ANTLER BROTH',need: 'antlers',buff:260,note: 'the mountain lends its strength'},];let recipeIndex=0;function cookStew(){const s=player.state;if(!nearCamp()){toast='Pitch camp first [C]';toastUntil=simMs+2400;return;}
for(let tries=0;tries<3;tries++){const r=RECIPES[recipeIndex%3];recipeIndex+=1;if(r.need&&s[r.need]<=0) continue;if(r.need) s[r.need]-=1;s.buff=r.buff;setExpression(player,'warm');toast=`${r.name} — ${r.note}`;toastUntil=simMs+3600;return;}}
function sleepPhase(){if(!nearCamp()){toast='Sleep at camp [C] then [T]';toastUntil=simMs+2400;return;}
applyPhase(phaseIndex+1);if(expansion){expansion.calendar.hour=[6,9,18,21][phaseIndex];expansion.calendar.minute=0;}setExpression(player,PHASES[phaseIndex].night?'awed':'calm');}
function setStance(name,silent){const s=player.state;if(s.mode!=='walk') return;s.stance=name;s.pose=name==='stand'?'stand':name;s.hidden=name!=='stand';s.noiseRadius=name==='prone'?0.3:name==='crouch'?0.55:1;setExpression(player,s.hidden?'focus':'calm');if(!silent)say(name==='prone'?'Prone — crawl slow, hardest to spot. Shift stands':name==='crouch'?'Crouching — sneak-walk, quiet. Shift stands':'Standing',2200);}
function toggleCrouch(){const s=player.state;setStance(s.stance==='crouch'?'stand':'crouch');}
function toggleProne(){const s=player.state;setStance(s.stance==='prone'?'stand':'prone');}
function toggleBow(){const s=player.state;if(s.mode!=='walk') return;s.stance='stand';s.noiseRadius=1;s.pose=s.pose==='bow'?'stand':'bow';s.hidden=s.pose==='bow';setExpression(player,s.pose==='bow'?'focus':'calm');}
function shootArrow(){const s=player.state;if(s.pose!=='bow') return;const origin=s.pos.clone();origin.y+=1.9;origin.x+=Math.sin(s.heading)*0.8;origin.z+=Math.cos(s.heading)*0.8;if(s.arrows<=0){say('No arrows — buy more at the farmers market');return;}
s.arrows-=1;looseArrow(arrows,origin,aimVelocity(s.heading,0.13,s.bowUpgraded?60:46));}
function rescue(){const s=player.state;const rp=expansion&&expansion.modules&&expansion.modules.safehouses&&expansion.modules.safehouses.debug&&expansion.modules.safehouses.debug.respawnPoint?expansion.modules.safehouses.debug.respawnPoint():null;const rx=rp?rp.x:150,rz=rp?rp.z:175;s.pos.set(rx,heightAt(rx,rz),rz);s.vel.set(0,0,0);s.vy=0;s.pose='stand';s.stance='stand';s.hidden=false;say(rp?`Rescued — back at your ${rp.label}`:'Rescued — back at the Meridian Vale gate');}
function saveGame(){if(erasingSave||title)return;
if(shot)return;
try{
const s=player.state;
localStorage.setItem('solstice-meridian',JSON.stringify({
sol:s.sol,xp:s.xp,lvl:s.lvl,arrows:s.arrows,hp:s.hp,stamina:s.stamina,
venison:s.venison||0,antlers:s.antlers||0,herbs:s.herbs||0,
hunted:s.hunted||0,bowUpgraded:Boolean(s.bowUpgraded),flags,
sideIndex,sideDone:[...sideDone],
lit:HELIOSTATS.map(h=>h.active?1:0),expansion:expansion?expansion.store:null,calendar:expansion?expansion.calendar:null}));
}catch(e){}
}
function loadGame(){
try{
const d=JSON.parse(localStorage.getItem('solstice-meridian')||'null');
if(!d||shot||typeof d!=='object'||Array.isArray(d))return;
const s=player.state;
const num=(v,fb,min,max)=>{const n=Number(v);
return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fb;};
s.sol=num(d.sol,s.sol,0,1e7);s.xp=num(d.xp,s.xp,0,1e7);
s.lvl=Math.round(num(d.lvl,s.lvl,1,999));s.arrows=Math.round(num(d.arrows,s.arrows,0,9999));
s.hp=num(d.hp,s.hp,1,100);s.stamina=num(d.stamina,s.stamina,0,100);
s.venison=Math.round(num(d.venison,0,0,9999));
s.antlers=Math.round(num(d.antlers,0,0,9999));
s.herbs=Math.round(num(d.herbs,0,0,9999));
s.hunted=Math.round(num(d.hunted,0,0,9999));
s.bowUpgraded=Boolean(d.bowUpgraded);
if(d.flags&&typeof d.flags==='object'&&!Array.isArray(d.flags))
for(const k of Object.keys(flags))
if(typeof d.flags[k]==='boolean')flags[k]=d.flags[k];
if(Array.isArray(d.sideDone))for(const i of d.sideDone)
if(Number.isInteger(i)&&i>=0&&i<SIDE_TASKS.length)sideDone.add(i);
sideIndex=Number.isInteger(d.sideIndex)&&d.sideIndex>=0
&&d.sideIndex<SIDE_TASKS.length&&!sideDone.has(d.sideIndex)?d.sideIndex:-1;
if(Array.isArray(d.lit))d.lit.forEach((v,i)=>{
if(v&&HELIOSTATS[i]&&!HELIOSTATS[i].active)
lightSite(HELIOSTATS[i],{silent:true});});
toast='Expedition restored';toastUntil=simMs+3200;
}catch(e){}
}
function nearestKeeper(){let best=null,bd=1e9;for(const k of keepers){const d=Math.hypot(k.mesh.position.x-player.state.pos.x,k.mesh.position.z-player.state.pos.z);if(d<bd){bd=d;best=k;}}
return {keeper:best,dist:bd};}
function stageShot(n){const s=player.state;camera.fov=58;flags.guard=true;sideIndex=1;
if(n>4||stageName){sideIndex=-1;const names={5:'cover',6:'buffalo',7:'bear',8:'fishing',9:'village',10:'tavern',11:'wardrobe',12:'ufo',13:'bigfoot',14:'anaconda',15:'crocodile',16:'courier',17:'statue'};
const menuStage=['menu','controls','options','guide','guide-mysteries','guide-controls','guide-partners'].includes(stageName);const framing=expansion?expansion.stage(menuStage||stageName==='weapons'?'cover':stageName==='split'?'market':stageName==='scope'?'buffalo':stageName==='gunsmith'||stageName==='living'?'market':stageName==='dock'?'riverlight':stageName==='fruittree'?'forage':(stageName||names[n]||'cover')):null;
if(framing){setMode(player,framing.mode||'walk');s.pose=framing.pose||'stand';s.hidden=false;
if(framing.pos){const fp=Array.isArray(framing.pos)?{x:framing.pos[0],z:framing.pos[1]}:framing.pos;s.pos.set(fp.x,0,fp.z);s.pos.y=framing.y??fp.y??heightAt(s.pos.x,s.pos.z);}
if(framing.heading!=null)s.heading=framing.heading;s.vel.set(0,0,0);
camYaw=framing.camYaw??camYaw;camPitch=framing.camPitch??0.18;camDist=camDistTarget=framing.camDist??16;camSmooth.set(0,-999,0);
camLook=framing.camLook??3;camHeight=framing.camHeight??1.2;camSide=framing.camSide??0;stageQuest=framing.quest||null;stageTarget=framing.target||null;
camera.fov=framing.fov??54;applyPhase(framing.phase??1,false);setExpression(player,framing.expression||'warm');}
if(stageName==='weapons'&&weapons){s.sol=9000;weapons.debug.grantLicence();weapons.buy('xbow-fine','pinewatch');weapons.buy('rev-pocket','riverlight');weapons.equip('rev-pocket');weapons.setAiming(false,camera);weapons.step(performance.now(),camera);}
if(stageName==='scope'&&weapons){s.sol=9000;weapons.debug.grantLicence();weapons.buy('scope-hunter','pinewatch');weapons.equip('scope-hunter');s.stance='prone';s.pose='prone';s.hidden=true;weapons.setAiming(true,camera);weapons.cycleZoom(camera);weapons.step(performance.now(),camera);}
if(stageName==='gunsmith'&&weapons){s.sol=9000;weapons.debug.grantLicence();weapons.buy('scope-hunter','meridian');weapons.equip('scope-hunter');weapons.setAiming(false,camera);weapons.step(performance.now(),camera);}
if(stageName==='split'&&split){split.setOrientation('vertical');split.join({sharedPurse:true,spawnNear:s});split.setQuest('Co-op courier run — two riders, one valley');split.setPrompt('P2: Arrows move · Num4/6 orbit · Num7/9 zoom');split.step(0.016,{},12.5,false);const hudEl2=document.getElementById('hud');if(hudEl2)hudEl2.style.clipPath='inset(0 50% 0 0)';}
if(menuStage&&menu){if(stageName==='menu')menu.showMain();else if(stageName==='controls')menu.showControls('main');else if(stageName==='options')menu.showOptions('main');else menu.showGuide('main',stageName==='guide-mysteries'?1:stageName==='guide-controls'?2:stageName==='guide-partners'?4:0);}toast='';toastUntil=0;camera.updateProjectionMatrix();return;}if(n===1){
lightSite(HELIOSTATS[0],{silent:true});
lightSite(HELIOSTATS[2],{silent:true});
lightSite(HELIOSTATS[3],{silent:true});
setMode(player,'rover');
player.state.pose='stand';
player.state.hidden=false;
s.pos.set(141,0,222);
s.heading=Math.atan2(150-141,84-216);
s.pos.y=heightAt(s.pos.x,s.pos.z);
s.vel.set(Math.sin(s.heading)*20,0,Math.cos(s.heading)*20);
camera.fov=54;
camYaw=0.85;
camPitch=0.13;
camDist=15;
camLook=4.4;
camHeight=1.0;
camSide=-2.4;
setExpression(player,'exhilarated');
applyPhase(1,false);
const back=new THREE.Vector3(-Math.sin(s.heading),0,-Math.cos(s.heading));
for(let i=0;i<22;i++)spawnDust(s.pos.clone().addScaledVector(back,i*1.2),back,0.75);
}
else if(n===2){lightSite(HELIOSTATS[2],{silent:true});lightSite(HELIOSTATS[0],{silent:true});setMode(player,'walk');player.state.pose='stand';player.state.hidden=false;s.pos.set(150,0,124);s.pos.y=heightAt(s.pos.x,s.pos.z)+0.24; //snapped to gate road
s.heading=Math.PI-0.35;s.pose='stand';setExpression(player,'calm');camera.fov=54;camYaw=Math.PI+0.18;camPitch=0.0;camDist=8.2;camLook=2.1;camHeight=0.8;camSide=0.6;}else if(n===3){lightSite(HELIOSTATS[2],{silent:true});setMode(player,'walk');player.state.pose='stand';player.state.hidden=false;const ry=Math.atan2(-38,34);const toWorld=(lx,lz)=>[188+lx*Math.cos(ry)+lz*Math.sin(ry),26-lx*Math.sin(ry)+lz*Math.cos(ry)];const [px,pz]=toWorld(2.8,3.6);s.pos.set(px,18.05,pz);s.heading=ry-0.44;s.pose='sit';setExpression(player,'warm');applyPhase(2,false);attachTankard();drinkHold=true;camera.fov=42;camYaw=ry-0.94;camPitch=0.05;camDist=3.1;camLook=0.95;camHeight=0.75;camSide=-0.35;}else if(n===4){
lightSite(HELIOSTATS[3],{silent:true});
lightSite(HELIOSTATS[2],{silent:true});
lightSite(HELIOSTATS[0],{silent:true});
setMode(player,'rover');
player.state.pose='stand';
player.state.hidden=false;
s.pos.set(132,0,224);
s.heading=Math.atan2(150-132,96-224);
s.pos.y=heightAt(s.pos.x,s.pos.z);
s.vel.set(Math.sin(s.heading)*24,0,Math.cos(s.heading)*24);
setExpression(player,'exhilarated');
applyPhase(1,false);
camera.fov=54;
camYaw=0.72;
camPitch=0.16;
camDist=12;
camLook=3.0;
camHeight=1.6;
camSide=3.2;
const back=new THREE.Vector3(-Math.sin(s.heading),0,-Math.cos(s.heading));
for(let i=0;i<26;i++)spawnDust(s.pos.clone().addScaledVector(back,i*1.15),back,0.7);
showMap=true;
}
camera.updateProjectionMatrix();toast='';toastUntil=0;}
loadGame();if(shot>=1) stageShot(shot);const MODE_LABEL={walk: 'ON FOOT',glide: 'THERMAL GLIDER',rover: 'ROVER'};const MODE_HINT={walk: 'E interact · F1 guide · H partners',glide: 'WASD steer · SPACE climb · SHIFT dive',rover: 'WASD · SHIFT boost · M map · J journal',};let prev=performance.now(),elapsed=0;function frame(now){requestAnimationFrame(frame);const dt=shot?0:Math.max(0,Math.min(0.05,(now-prev)/1000));prev=now;elapsed=shot?12.5:elapsed+dt;simMs=shot?12500:simMs+dt*1000;const inputBlocked=title||journal.isOpen()||showInv||(expansion&&expansion.ui.isOpen())||(menu&&menu.isOpen());const input=inputBlocked?{forward:0,strafe:0,up:0,boost:false}:{forward:(keys.KeyW||(!split?.active&&keys.ArrowUp)?1:0)-(keys.KeyS||(!split?.active&&keys.ArrowDown)?1:0),strafe:(keys.KeyD||(!split?.active&&keys.ArrowRight)?1:0)-(keys.KeyA||(!split?.active&&keys.ArrowLeft)?1:0),up:keys.Space?1:0,boost:!!(keys.ShiftLeft||keys.ShiftRight)};const s=player.state;const movedByExpansion=!shot&&expansion&&expansion.moveOverride(dt,input,camYaw);
if(movedByExpansion){const rig=player.rigs[s.mode];rig.position.copy(s.pos);rig.rotation.set(0,s.heading,0);
const hum=rig.userData.humanoid;if(hum)applyPose(hum,(s.pose==='sit'||s.pose==='ride')?'sitCamp':'idle',elapsed);}
else if(!shot) stepPlayer(player,input,camYaw,dt);else stepPlayer(player,{forward:0,strafe:0,up:0,boost:false},camYaw,0.001);
if(split&&split.active&&!title){split.setQuest(expansion?expansion.objective():'');split.step(shot?0.016:dt,keys,elapsed,inputBlocked);}
if(weapons&&!title)weapons.step(performance.now(),camera);
if(living&&!title)living.step(shot?0.016:dt,elapsed,performance.now());
if(weapons2&&split&&split.active&&!title)weapons2.step(performance.now(),camera);
if(!shot){camDist+=(camDistTarget-camDist)*Math.min(1,dt*7);if(menu&&menu.options.autoRecenter&&!dragging&&(input.forward||input.strafe)&&performance.now()-lastDragAt>2500){let dh=(s.heading+Math.PI)-camYaw;while(dh>Math.PI)dh-=Math.PI*2;while(dh<-Math.PI)dh+=Math.PI*2;camYaw+=dh*Math.min(1,dt*1.6);}if(menu){const targetFov=menu.options.fov-(s.pose==='bow'?14:0);if(Math.abs(camera.fov-targetFov)>0.02){camera.fov+=(targetFov-camera.fov)*Math.min(1,dt*8);camera.updateProjectionMatrix();}}}
const inVillage=Math.hypot(s.pos.x-150,s.pos.z-60)<78;const effDist=inVillage&&s.mode==='walk'?Math.min(camDist,13):camDist;const cx=s.pos.x+Math.sin(camYaw)*Math.cos(camPitch)*effDist;const cz=s.pos.z+Math.cos(camYaw)*Math.cos(camPitch)*effDist;const cy=Math.max(s.pos.y+Math.sin(camPitch)*effDist+camHeight,heightAt(cx,cz)+1.6);let camY=cy;for(let i=1;i<=4&&!inVillage;i++){const t=i/4;
camY=Math.max(camY,heightAt(s.pos.x+(cx-s.pos.x)*t,s.pos.z+(cz-s.pos.z)*t)+2.2);}
{const wantX=Math.max(-1180,Math.min(1180,cx)),wantZ=Math.max(-1180,Math.min(1180,cz));if(shot||camSmooth.y<-900||camSmooth.distanceTo(new THREE.Vector3(wantX,camY,wantZ))>70)camSmooth.set(wantX,camY,wantZ);else camSmooth.lerp(new THREE.Vector3(wantX,camY,wantZ),1-Math.exp(-dt*11));camera.position.copy(camSmooth);}camera.lookAt(s.pos.x+Math.cos(camYaw)*camSide,s.pos.y+camLook,s.pos.z-Math.sin(camYaw)*camSide);const snapX=Math.round(s.pos.x/4)*4,snapZ=Math.round(s.pos.z/4)*4;
sun.position.set(snapX-1400,s.pos.y+PHASES[phaseIndex].sunY,snapZ-900);
sun.target.position.set(snapX,s.pos.y,snapZ);heroFill.position.set(camera.position.x,camera.position.y+7,camera.position.z);heroFill.target.position.copy(s.pos);goldRim.position.set(s.pos.x*2-camera.position.x,s.pos.y+9,s.pos.z*2-camera.position.z);goldRim.target.position.copy(s.pos);clouds.position.x=Math.sin(elapsed*0.008)*120;if(s.buff>0) s.buff-=dt;
if(!shot){phaseT+=dt;if(phaseT>240){phaseT=0;/* calendar clock drives phases now */}
saveT+=dt;if(saveT>20){saveT=0;saveGame();}
if(s.pos.y<heightAt(s.pos.x,s.pos.z)-6||(s.mode==='walk'&&s.pos.y<3.4&&
Math.hypot(s.pos.x+60,s.pos.z-430)<200)) rescue();}const exerting=input.boost&&(input.forward||input.strafe);s.stamina=Math.max(0,Math.min(100,s.stamina+(exerting?-16:11)*dt));stepFace(player,elapsed);stepHerd(herd,shot?0.001:dt,elapsed,s.pos,s.hidden);stepEagles(eagles,dt,elapsed);stepKeepers(keepers,elapsed,s.pos);stepCamp(camp,elapsed);
{let glow=0;if(camp.pitched){const fp=camp.fire.getWorldPosition(new THREE.Vector3());glow=Math.max(0,1-fp.distanceTo(s.pos)/9);}
for(const r of Object.values(player.rigs)){const h=r.userData.humanoid;if(h&&h.skinMat) h.skinMat.emissiveIntensity=0.4+glow*glow*0.95;}}
stepCritters(critters,shot?0.001:dt,elapsed,s.pos);stepVillage(village,elapsed,s.pos);stepVegetation(elapsed);stepFalls(elapsed);if(simMs<drinkUntil||drinkHold){const f=drinkHold?0.15:1-(drinkUntil-simMs)/2600;const lift=Math.sin(Math.min(1,f*1.15)*Math.PI);const rig=player.rigs.walk.userData.humanoid;rig.shoulders.R.rotation.x=-0.5-lift*1.25;rig.elbows.R.rotation.x=-0.4-lift*1.15;rig.wrists.R.rotation.y=65*Math.PI/180; //pronation 65°:palm wraps the handle
for(const f of rig.hands.R.fingers){f.knuckle.rotation.x=f.thumb?-0.5:-1.18;f.mid.rotation.x=f.thumb?-0.6:-1.05;}
rig.headPivot.rotation.x=-lift*0.38;
{//hero tankard world-locked upright,tilted 14° toward camera,drip side (+z) to camera
const tk=village.heroTankard;tk.updateWorldMatrix(true,false);const tp=new THREE.Vector3();tk.getWorldPosition(tp);const toCam=camera.position.clone().sub(tp);toCam.y=0;toCam.normalize();const tilt=14*Math.PI/180;const yAxis=new THREE.Vector3(0,Math.cos(tilt),0).addScaledVector(toCam,Math.sin(tilt));const zAxis=toCam.clone().addScaledVector(yAxis,-toCam.dot(yAxis)).normalize();const xAxis=new THREE.Vector3().crossVectors(yAxis,zAxis);const worldQ=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis,yAxis,zAxis));const parentQ=new THREE.Quaternion();tk.parent.getWorldQuaternion(parentQ);tk.quaternion.copy(parentQ.invert().multiply(worldQ));const wp=new THREE.Vector3();rig.wrists.R.getWorldPosition(wp);const right=new THREE.Vector3().crossVectors(toCam.clone().negate(),new THREE.Vector3(0,1,0)).normalize();const want=wp.addScaledVector(right,-0.13).add(new THREE.Vector3(0,-0.2,0))
.addScaledVector(toCam,0.03);tk.position.copy(tk.parent.worldToLocal(want));}
if(f>0.97) village.heroTankard.visible=false;}
stepWeather(weather,dt,elapsed,s.pos,s.pos.y);if(expansion)expansion.step(shot?0.001:dt,elapsed,input,camYaw);
{let tx=null,td=90;for(const st of herd.stags){const d=st.mesh.position.distanceTo(s.pos);if(d<td){td=d;tx=st.mesh.position;}}
if(tx){let rel=Math.atan2(tx.x-s.pos.x,tx.z-s.pos.z)-s.heading;while(rel>Math.PI) rel-=Math.PI*2;while(rel<-Math.PI) rel+=Math.PI*2;setGaze(Math.max(-1,Math.min(1,rel*1.4)));}else setGaze(Math.sin(elapsed*0.4)*0.5);}
nightSky.ribbons.forEach((r,i)=>{r.position.x=Math.sin(elapsed*0.05+i*2)*220;});const hitStag=stepArrows(arrows,dt,herd);if(hitStag){s.venison+=2;s.antlers+=1;s.hunted+=1;gainXp(30);setExpression(player,'exhilarated');toast='SOLSTICE STAG DOWN — +2 venison · +1 golden antler';toastUntil=simMs+4200;}
if(s.pose==='bow'){aim.line.visible=aim.ring.visible=true;const origin=s.pos.clone();origin.y+=1.9;updateAimCurve(aim,origin,aimVelocity(s.heading,0.13));}else aim.line.visible=aim.ring.visible=false;ring.rotation.y=elapsed*0.05;ring.userData.inner.rotation.z=elapsed*0.12;const awake=litCount()>=5;ring.userData.heart.material.emissiveIntensity=awake?2.6+Math.sin(elapsed*3)*0.7:0.7;ring.position.y=RING.y+Math.sin(elapsed*0.4)*3;for(const b of sites){b.group.userData.petals.rotation.y=elapsed*0.25;b.group.userData.orb.rotation.y=elapsed*0.8;if(b.beam.visible){b.beam.children[0].material.opacity=0.28+Math.sin(elapsed*2.4)*0.07;b.beam.children[1].material.opacity=0.84+Math.sin(elapsed*3.1)*0.10;}}
const back=new THREE.Vector3(-Math.sin(s.heading),0,-Math.cos(s.heading));const side=new THREE.Vector3(Math.cos(s.heading),0,-Math.sin(s.heading));if(s.mode==='glide'){trailL.visible=trailR.visible=true;pushTrail(trailL,s.pos.clone().addScaledVector(side,-2.9));pushTrail(trailR,s.pos.clone().addScaledVector(side,2.9));}else if(!shot) trailL.visible=trailR.visible=false;if(s.mode==='rover'&&Math.hypot(s.vel.x,s.vel.z)>6) spawnDust(s.pos,back);stepDust(dt);const near=nearestSite();if(near.site&&!near.site.active){interactRing.visible=true;interactRing.position.set(near.site.x,near.site.y+1.2,near.site.z);const pulse=1+Math.sin(elapsed*3)*0.12;interactRing.scale.set(pulse,pulse,1);}else interactRing.visible=false;const routeTarget=HELIOSTATS.find(x=>!x.active);chevrons.forEach((ch,i)=>{if(!routeTarget){ch.visible=false;return;}
ch.visible=true;const f=(i+1)/(chevrons.length+1);const x=s.pos.x+(routeTarget.x-s.pos.x)*f;const z=s.pos.z+(routeTarget.z-s.pos.z)*f;ch.position.set(x,Math.max(heightAt(x,z),s.pos.y)+7+Math.sin(elapsed*2.6+i)*1.1,z);ch.rotation.set(Math.PI/2,0,-Math.atan2(routeTarget.x-s.pos.x,routeTarget.z-s.pos.z));});
{const groundY=s.mode==='glide'?heightAt(s.pos.x,s.pos.z):s.pos.y;const alt=Math.max(0,s.pos.y-groundY);const br=s.mode==='rover'?3.1:s.mode==='glide'?2.2+alt*0.03:1.05;contactBlob.position.set(s.pos.x,groundY+0.07,s.pos.z);contactBlob.scale.set(br,br*0.74,1);contactBlob.material.opacity=Math.max(0.07,0.32-alt*0.0022);contactBlob.rotation.z=-s.heading;}
if(title){//title-screen orbit over Meridian Vale
const a=elapsed*0.07;camera.position.set(150+Math.sin(a)*168,82+Math.sin(elapsed*0.11)*12,60+Math.cos(a)*168);camera.lookAt(105,28,78);}
if(!title) journal.step(dt,s);if(split&&split.active&&!title)split.render();else renderer.render(scene,camera);const {site,dist}=nearestSite();const next=HELIOSTATS.find(x=>!x.active);updateTouchVisibility();if(title) hctx.clearRect(0,0,innerWidth,innerHeight);else drawHud(hctx,innerWidth,innerHeight,{pos:s.pos,heading:s.heading,camYaw,objective:(expansion&&expansion.objective())||(awake?'The Ring burns over Kaldur':`Light the heliostats — ${litCount()} / 5`),subObjective:(expansion?expansion.statusLine().split(' · ').slice(0,2).join(' · '):'')+(awake?' · Free roam: five villages'
:next?` · Next heliostat ${Math.round(Math.hypot(next.x - s.pos.x, next.z - s.pos.z))} m`:''),biome:biomeAt(s.pos.x,s.pos.z).name,target:questTarget(),modeLabel:(expansion&&expansion.debug&&expansion.debug.partners&&expansion.debug.partners.riding)?`RIDING ${(expansion.debug.partners.names.horse||'HORSE').toUpperCase()}`:MODE_LABEL[s.mode],modeHint:(expansion&&expansion.debug&&expansion.debug.partners&&expansion.debug.partners.riding)?'WASD · SHIFT gallop · E dismount':MODE_HINT[s.mode],metric:s.mode==='glide'?`ALT ${Math.round(s.pos.y)} m`
:s.mode==='rover'?`${Math.round(Math.hypot(s.vel.x, s.vel.z) * 3.6)} km/h`
:`ELEV ${Math.round(s.pos.y)} m`,prompt:(()=>{const found=resolveInteraction();if(found)return found.label;if(nearCamp())return 'F cook stew · T sleep · C pack camp';if(s.pose==='bow')return 'Q — loose the sun-arrow';return '';})(),faceCanvas,expression:s.expression,statusLine: `${PHASES[phaseIndex].name} · venison ${s.venison} · antlers ${s.antlers}`
+` · arrows ${s.arrows}`+(s.buff>0?` · BUFF ${Math.ceil(s.buff)}s`:'')+(s.hidden?' · HIDDEN':''),toast:simMs<toastUntil?toast:'',quest:questView(),showInv,rpg: {hp:s.hp,stamina:s.stamina,xp:s.xp,lvl:s.lvl,slot:s.slot,slots: [['🏹','Bow'],['🍺','Ale'],['🍖','Meat'],['🗺','Map']],inv: [['🏹','Sun-Bow',1],['➶','Arrows',s.arrows],['🍖','Venison',s.venison],['🦌','Antlers',s.antlers],['🍺','Golden Ale',flags.beerBard?1:0],['🛏','Inn Key',flags.sleptInn?1:0],['🪙','SOL',s.sol],['🗺','Survey Map',1],['⛺','Camp Kit',1],['🔭','Monocular',1],['🌿','Herbs',s.herbs],['⚒','Smith Mark',s.bowUpgraded?1:0],['🥩','Meat',expansion?expansion.store.goods.meat||0:0],['🧶','Hides',expansion?expansion.store.goods.hides||0:0],['🐟','Fish',expansion?expansion.store.goods.fish||0:0],['🌾','Crops',expansion?expansion.store.goods.crop||0:0],['🪙','Bar Tokens',expansion&&expansion.store.tavern?expansion.store.tavern.tokens||0:0]]},showMap,});}
if(params.has('debug'))window.__solstice={player,journal,flags,HELIOSTATS,TRAVEL,resolveInteraction,tryActivate,lightSite,saveGame,loadGame,stageShot,keys,get simMs(){return simMs;},get camYaw(){return camYaw;},setMode:(m)=>setMode(player,m),get title(){return title;},get showMap(){return showMap;},get showInv(){return showInv;},get sideIndex(){return sideIndex;},get sideDone(){return [...sideDone];},expansion,menu,camera,get camYaw2(){return camYaw;},get camDist(){return camDist;},get camDistTarget(){return camDistTarget;},setCam:(yaw,dist)=>{camYaw=yaw;if(dist){camDist=camDistTarget=dist;}camSmooth.set(0,-999,0);},setStance,split:split?split.debug:null,toggleSplit,weapons:weapons?weapons.debug:null,weapons2:weapons2?weapons2.debug:null,living:living?living.debug:null,stage:(name)=>expansion?expansion.stage(name):null};
requestAnimationFrame(frame);
