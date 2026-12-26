// Canvas HUD: compact compass ribbon, objective and quest pills, face/status
// panel, RPG bars and slots, inventory grid, topographic minimap (player,
// objective target and dashed route) and full survey map pre-rendered from
// the heightfield. Exports: buildTopoMap drawHud
// Polish 2026-12-25: panels ~25% smaller, objective wraps inside its pill
// (never under the compass), hints truncate with an ellipsis instead of
// running off-screen, compass clutter reduced to cardinals + nearest
// unlit heliostat + objective diamond.
import {drawFacePanel} from './characterAnatomy.js';
import {WORLD,HALF,heightAt,groundColour,biomeAt,HELIOSTATS,RING,LAKE,VILLAGE,FALLS} from './worldHeightfield.js';
let topoCanvas=null;
export function buildTopoMap(size=480){if(topoCanvas)return topoCanvas;const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d');const img=ctx.createImageData(size,size);for(let py=0;py<size;py++){for(let px=0;px<size;px++){const x=(px/size)*WORLD-HALF;const z=(py/size)*WORLD-HALF;const h=heightAt(x,z);const col=groundColour(x,z,h,0.25);const band=Math.abs(((h/14)%1+1)%1-0.5);const contour=band>0.44?0.72:1;const shade=0.88+Math.max(-0.25,Math.min(0.25,(heightAt(x+26,z)-h)/60));const lake=Math.hypot(x-LAKE.x,z-LAKE.z)<LAKE.r&&h<LAKE.y+1;const i=(py*size+px)*4;if(lake){img.data.set([36,170,196,255],i);continue;}img.data[i]=Math.min(255,col[0]*255*contour*shade);img.data[i+1]=Math.min(255,col[1]*255*contour*shade);img.data[i+2]=Math.min(255,col[2]*255*contour*shade);img.data[i+3]=255;}}ctx.putImageData(img,0,0);topoCanvas=c;return c;}
const INK='#0b0f1a',GOLD='#f4c44e',PAPER='rgba(11,15,26,0.80)';
function pill(ctx,x,y,w,h,r=12){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=PAPER;ctx.fill();ctx.strokeStyle='rgba(36,26,16,0.9)';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle=GOLD;ctx.lineWidth=2;ctx.stroke();}
const worldToMap=(v,size)=>((v+HALF)/WORLD)*size;
function camCone(ctx,x,y,r,yaw){const a=Math.atan2(-Math.cos(yaw),-Math.sin(yaw));ctx.fillStyle='rgba(83,233,255,0.20)';ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,r,a-0.42,a+0.42);ctx.closePath();ctx.fill();}
function fit(ctx,text,maxW){text=String(text||'');if(ctx.measureText(text).width<=maxW)return text;while(text.length>1&&ctx.measureText(text+'…').width>maxW)text=text.slice(0,-1);return text.trimEnd()+'…';}
function wrap2(ctx,text,maxW){const words=String(text||'').split(/\s+/).filter(Boolean);const lines=[];let cur='';for(const w of words){const t=cur?cur+' '+w:w;if(ctx.measureText(t).width<=maxW||!cur)cur=t;else{lines.push(cur);cur=w;if(lines.length===2)break;}}if(lines.length<2&&cur)lines.push(cur);if(lines.length===2){const used=lines.join(' ').split(/\s+/).length;if(used<words.length)lines[1]=fit(ctx,lines[1]+' '+words.slice(used).join(' '),maxW);}return lines.length?lines:[''];}
export function drawHud(ctx,W,H,view){
ctx.clearRect(0,0,W,H);
const vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.46,W/2,H/2,Math.max(W,H)*0.74);
vg.addColorStop(0,'rgba(5,8,20,0)');vg.addColorStop(1,'rgba(5,8,20,0.34)');
ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);ctx.textBaseline='middle';
const small=W<700;
// ---- objective pill (top-left), text wraps inside, never under compass
const ow=small?W-24:Math.min(302,W*0.30),ox=12,oy=12;
ctx.font='700 16px system-ui, sans-serif';
const objLines=wrap2(ctx,view.objective||'',ow-28);
const oh=objLines.length>1?92:72;
pill(ctx,ox,oy,ow,oh,14);
ctx.textAlign='left';ctx.fillStyle=GOLD;ctx.font='800 12px system-ui, sans-serif';
ctx.fillText('SOLSTICE MERIDIAN',ox+14,oy+17);
HELIOSTATS.forEach((s,i)=>{ctx.fillStyle=s.active?'#7dffb0':'rgba(255,255,255,0.30)';ctx.beginPath();ctx.arc(ox+ow-78+i*17,oy+17,5,0,Math.PI*2);ctx.fill();});
ctx.fillStyle='#ffffff';ctx.font='700 16px system-ui, sans-serif';
objLines.forEach((ln,i)=>ctx.fillText(ln,ox+14,oy+40+i*19));
ctx.fillStyle='rgba(255,255,255,0.78)';ctx.font='500 12px system-ui, sans-serif';
ctx.fillText(fit(ctx,view.subObjective||'',ow-28),ox+14,oy+oh-13);
// ---- compass (compact; below objective on narrow screens)
const cw=small?Math.min(300,W-24):Math.min(360,Math.max(240,W-ow-300)),cx=W/2-cw/2,cy=small?oy+oh+10:14,ch=32;
pill(ctx,cx,cy,cw,ch,16);
ctx.save();ctx.beginPath();ctx.roundRect(cx,cy,cw,ch,16);ctx.clip();
const dirs=['N','NE','E','SE','S','SW','W','NW'];
const headingDeg=((180-view.heading*180/Math.PI)%360+360)%360;
const pxPerDeg=(cw/2-14)/90;
ctx.font='700 14px system-ui, sans-serif';ctx.textAlign='center';
for(let k=0;k<24;k++){const deg=k*15;const rel=((deg-headingDeg+540)%360)-180;if(Math.abs(rel)>92)continue;const x=W/2+rel*pxPerDeg;
if(k%3===0){ctx.fillStyle=deg===0?GOLD:'#ffffff';ctx.fillText(dirs[k/3],x,cy+17);}
else{ctx.fillStyle='rgba(255,255,255,0.45)';ctx.fillRect(x-1,cy+12,2,9);}}
const nearestUnlit=HELIOSTATS.filter(s=>!s.active).sort((a,b)=>Math.hypot(a.x-view.pos.x,a.z-view.pos.z)-Math.hypot(b.x-view.pos.x,b.z-view.pos.z))[0];
const mark=(tx,tz,colour,diamond)=>{const bearing=Math.atan2(tx-view.pos.x,-(tz-view.pos.z))*180/Math.PI;const rel=((bearing-headingDeg+540)%360)-180;if(Math.abs(rel)>=90)return;const x=W/2+rel*pxPerDeg;ctx.fillStyle=colour;ctx.beginPath();if(diamond){ctx.moveTo(x,cy+3);ctx.lineTo(x+5,cy+9);ctx.lineTo(x,cy+15);ctx.lineTo(x-5,cy+9);}else{ctx.moveTo(x,cy+4);ctx.lineTo(x-5,cy+13);ctx.lineTo(x+5,cy+13);}ctx.closePath();ctx.fill();};
if(nearestUnlit)mark(nearestUnlit.x,nearestUnlit.z,GOLD,false);
if(view.target)mark(view.target.x,view.target.z,'#53e9ff',true);
ctx.restore();
ctx.fillStyle=GOLD;ctx.beginPath();ctx.moveTo(W/2,cy-3);ctx.lineTo(W/2-6,cy-11);ctx.lineTo(W/2+6,cy-11);ctx.closePath();ctx.fill();
// ---- face + status (compact)
const faceY=oy+oh+(small?44:16);
if(view.faceCanvas&&!small){const fx=36,fr=23;ctx.save();ctx.beginPath();ctx.arc(fx,faceY+fr,fr,0,Math.PI*2);ctx.clip();drawFacePanel(view.faceCanvas.getContext('2d'),view.expression,false,0,true);ctx.drawImage(view.faceCanvas,fx-fr,faceY,fr*2,fr*2);ctx.restore();ctx.strokeStyle=GOLD;ctx.lineWidth=2;ctx.beginPath();ctx.arc(fx,faceY+fr,fr,0,Math.PI*2);ctx.stroke();ctx.textAlign='left';ctx.fillStyle='#ffffff';ctx.font='800 13px system-ui, sans-serif';ctx.fillText(`SURVEYOR · ${String(view.expression||'').toUpperCase()}`,68,faceY+13);ctx.fillStyle='rgba(255,255,255,0.82)';ctx.font='600 12px system-ui, sans-serif';ctx.fillText(fit(ctx,view.statusLine||'',238),68,faceY+33);}
// ---- RPG bars + quick slots
if(view.rpg){const r=view.rpg,bx=12,bw=small?168:222,by=small?oy+oh+52:faceY+56;
const bar=(y,frac,col,label)=>{ctx.fillStyle='rgba(11,15,26,0.85)';ctx.beginPath();ctx.roundRect(bx,y,bw,18,7);ctx.fill();ctx.strokeStyle='rgba(36,26,16,0.9)';ctx.lineWidth=3;ctx.stroke();ctx.fillStyle=col;ctx.beginPath();ctx.roundRect(bx+2,y+2,Math.max(0,(bw-4)*Math.max(0,Math.min(1,frac))),14,5);ctx.fill();ctx.fillStyle='#ffffff';ctx.font='900 11px system-ui, sans-serif';ctx.textAlign='left';ctx.fillText(label,bx+9,y+10);};
bar(by,r.hp/100,'#e63e2e',`HP ${Math.round(r.hp)} / 100`);
bar(by+22,r.stamina/100,'#3ec95e',`STAMINA ${Math.round(r.stamina)}`);
bar(by+44,r.xp/(r.lvl*100),'#8a5ad9',`LVL ${r.lvl}   XP ${r.xp} / ${r.lvl*100}`);
if(!small){const sw=68,sy=H-196;r.slots.forEach(([icon,label],i)=>{const x=12,y=sy+i*47;ctx.fillStyle=i===r.slot?'rgba(244,196,78,0.92)':'rgba(11,15,26,0.82)';ctx.beginPath();ctx.roundRect(x,y,sw,41,10);ctx.fill();ctx.strokeStyle='rgba(36,26,16,0.9)';ctx.lineWidth=3;ctx.stroke();ctx.textAlign='center';ctx.font='19px system-ui, sans-serif';ctx.fillText(icon,x+19,y+21);ctx.fillStyle=i===r.slot?'#241a10':'#ffffff';ctx.font='800 10px system-ui, sans-serif';ctx.textAlign='left';ctx.fillText(`${i+4}`,x+35,y+14);ctx.fillText(label,x+35,y+29);});}}
// ---- inventory
if(view.showInv&&view.rpg){const cols=6,cell=Math.max(52,Math.min(92,(W-72)/6,(H-190)/4)),iw=cols*cell+36,ih=4*cell+92;const ix=W/2-iw/2,iy=H/2-ih/2;pill(ctx,ix,iy,iw,ih,18);ctx.textAlign='left';ctx.fillStyle=GOLD;ctx.font='900 24px system-ui, sans-serif';ctx.fillText('INVENTORY',ix+22,iy+38);ctx.fillStyle='#ffffff';ctx.font='700 15px system-ui, sans-serif';ctx.fillText('I close · 4-7 quick-equip',ix+190,iy+38);for(let i=0;i<24;i++){const x=ix+18+(i%cols)*cell,y=iy+62+Math.floor(i/cols)*cell;ctx.fillStyle='rgba(255,255,255,0.10)';ctx.beginPath();ctx.roundRect(x,y,cell-10,cell-10,12);ctx.fill();ctx.strokeStyle='rgba(244,196,78,0.6)';ctx.lineWidth=2;ctx.stroke();const item=view.rpg.inv[i];if(item&&item[2]>0){ctx.textAlign='center';ctx.font='34px system-ui, sans-serif';ctx.fillText(item[0],x+(cell-10)/2,y+34);ctx.fillStyle='#ffffff';ctx.font='800 13px system-ui, sans-serif';ctx.fillText(item[1],x+(cell-10)/2,y+60);ctx.fillStyle=GOLD;ctx.fillText(`×${item[2]}`,x+(cell-10)/2,y+76);}}}
// ---- minimap with player, target and dashed route
if(!view.showMap){const ms=small?112:150,mx=small?W-ms-12:92,my=small?oy+oh+52:H-ms-14;
ctx.save();ctx.beginPath();ctx.roundRect(mx,my,ms,ms,14);ctx.clip();
ctx.drawImage(buildTopoMap(),mx,my,ms,ms);ctx.fillStyle='rgba(10,14,36,0.10)';ctx.fillRect(mx,my,ms,ms);
const px=mx+worldToMap(view.pos.x,ms),py=my+worldToMap(view.pos.z,ms);
if(view.target){const tx=mx+worldToMap(view.target.x,ms),ty=my+worldToMap(view.target.z,ms);
ctx.strokeStyle='rgba(83,233,255,0.95)';ctx.lineWidth=2.5;ctx.setLineDash([6,5]);ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(tx,ty);ctx.stroke();ctx.setLineDash([]);
ctx.fillStyle='#53e9ff';ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(tx,ty-9);ctx.lineTo(tx+7,ty);ctx.lineTo(tx,ty+9);ctx.lineTo(tx-7,ty);ctx.closePath();ctx.fill();ctx.stroke();}
for(const s of HELIOSTATS){const x=mx+worldToMap(s.x,ms),y=my+worldToMap(s.z,ms);ctx.fillStyle=s.active?'#7dffb0':GOLD;ctx.strokeStyle=INK;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,y-6);ctx.lineTo(x+5,y);ctx.lineTo(x,y+6);ctx.lineTo(x-5,y);ctx.closePath();ctx.fill();ctx.stroke();}
const vx=mx+worldToMap(VILLAGE.x,ms),vy=my+worldToMap(VILLAGE.z,ms);ctx.fillStyle='#ffb45e';ctx.strokeStyle=INK;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(vx,vy-7);ctx.lineTo(vx+6,vy-1);ctx.lineTo(vx+4,vy-1);ctx.lineTo(vx+4,vy+6);ctx.lineTo(vx-4,vy+6);ctx.lineTo(vx-4,vy-1);ctx.lineTo(vx-6,vy-1);ctx.closePath();ctx.fill();ctx.stroke();
const rx=mx+worldToMap(RING.x,ms),ry=my+worldToMap(RING.z,ms);ctx.strokeStyle='#ffe9b0';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(rx,ry,7,0,Math.PI*2);ctx.stroke();
camCone(ctx,px,py,28,view.camYaw??0);
ctx.save();ctx.translate(px,py);ctx.rotate(Math.PI-view.heading);ctx.fillStyle='#ffffff';ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(6,7);ctx.lineTo(0,3);ctx.lineTo(-6,7);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
ctx.restore();ctx.strokeStyle=GOLD;ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(mx,my,ms,ms,14);ctx.stroke();
ctx.fillStyle='#ffffff';ctx.font='800 13px system-ui, sans-serif';ctx.textAlign='left';ctx.fillText('N',mx+ms/2-4,my+12);}
// ---- quest pill (contextual lines supplied by main)
if(view.quest&&!view.showMap&&W>=900){const qw=268,qx=W-qw-12,lines=view.quest.lines.slice(0,3);
pill(ctx,qx,12,qw,44+lines.length*22,14);ctx.textAlign='left';ctx.fillStyle=GOLD;ctx.font='800 13px system-ui, sans-serif';ctx.fillText(view.quest.title,qx+14,29);
ctx.textAlign='right';ctx.fillStyle='#ffe9b0';ctx.font='800 15px system-ui, sans-serif';ctx.fillText(view.quest.wallet,qx+qw-14,29);
ctx.textAlign='left';ctx.font='600 13.5px system-ui, sans-serif';
lines.forEach((ln,i)=>{ctx.fillStyle=ln.startsWith('✓')?'#7dffb0':'#ffffff';ctx.fillText(fit(ctx,ln,qw-28),qx+14,52+i*22);});}
// ---- mode / biome pill (hint always fits)
if(!view.showMap){const modeW=small?Math.min(228,W-24):238,modeX=W-modeW-12,modeY=small?H-238:H-92;
pill(ctx,modeX,modeY,modeW,80,14);ctx.textAlign='left';ctx.fillStyle=GOLD;ctx.font='800 12px system-ui, sans-serif';
ctx.fillText(fit(ctx,String(view.biome||'').toUpperCase(),modeW-96),modeX+14,modeY+17);
if(view.metric){ctx.fillStyle='#53e9ff';ctx.font='700 13px system-ui, sans-serif';ctx.textAlign='right';ctx.fillText(view.metric,modeX+modeW-14,modeY+17);ctx.textAlign='left';}
ctx.fillStyle='#ffffff';ctx.font='700 21px system-ui, sans-serif';ctx.fillText(fit(ctx,view.modeLabel||'',modeW-28),modeX+14,modeY+42);
ctx.fillStyle='rgba(255,255,255,0.78)';ctx.font='500 12px system-ui, sans-serif';
ctx.fillText(fit(ctx,view.modeHint||'',modeW-28),modeX+14,modeY+64);}
// ---- toast / interaction prompt
const say=view.toast||view.prompt;
if(say){let fs=view.toast?18:19;ctx.textAlign='center';
do{ctx.font=`800 ${fs}px system-ui, sans-serif`;fs-=1;}while(ctx.measureText(say).width>W-80&&fs>12);
const tw=Math.min(W-24,ctx.measureText(say).width+44);
const sayY=small?oy+oh+96:H-58;
pill(ctx,W/2-tw/2,sayY,tw,44,14);ctx.fillStyle=view.toast?'#ffe9b0':'#ffffff';ctx.fillText(say,W/2,sayY+23);}
// ---- full survey map
if(view.showMap){ctx.fillStyle='rgba(8,10,28,0.34)';ctx.fillRect(0,0,W,H);const size=Math.min(H-240,520,W-52),ox=W-size-26,oy2=Math.max(76,(H-size)/2+16);ctx.save();ctx.globalAlpha=0.90;ctx.drawImage(buildTopoMap(),ox,oy2,size,size);ctx.restore();ctx.strokeStyle=GOLD;ctx.lineWidth=3;ctx.strokeRect(ox,oy2,size,size);ctx.fillStyle='#ffffff';ctx.font='800 26px system-ui, sans-serif';ctx.textAlign='center';ctx.fillText('KALDUR — TOPOGRAPHIC SURVEY',ox+size/2,oy2-26);ctx.font='600 15px system-ui, sans-serif';
const labels=[['TURQUOISE SALT FLATS',-780,-720],['OCHRE DUNES',820,-680],['EMERALD STEPPE',-260,-40],['BASALT CANYON',-760,780],['ALPINE SNOWFIELD',780,820],['⌂ MERIDIAN VALE',VILLAGE.x,VILLAGE.z]];
for(const [name,x,z] of labels){const lx=ox+worldToMap(x,size),ly=oy2+worldToMap(z,size);ctx.fillStyle='rgba(16,20,44,0.72)';const w=ctx.measureText(name).width+16;ctx.beginPath();ctx.roundRect(lx-w/2,ly+14,w,24,8);ctx.fill();ctx.fillStyle='#ffffff';ctx.textAlign='center';ctx.fillText(name,lx,ly+27);}
for(const s of HELIOSTATS){const x=ox+worldToMap(s.x,size),y=oy2+worldToMap(s.z,size);ctx.fillStyle=s.active?'#7dffb0':GOLD;ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y-11);ctx.lineTo(x+8,y);ctx.lineTo(x,y+11);ctx.lineTo(x-8,y);ctx.closePath();ctx.fill();ctx.stroke();}
const px2=ox+worldToMap(view.pos.x,size),py2=oy2+worldToMap(view.pos.z,size);
if(view.target){const tx=ox+worldToMap(view.target.x,size),ty=oy2+worldToMap(view.target.z,size);ctx.strokeStyle='rgba(83,233,255,0.95)';ctx.lineWidth=3;ctx.setLineDash([8,6]);ctx.beginPath();ctx.moveTo(px2,py2);ctx.lineTo(tx,ty);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#53e9ff';ctx.strokeStyle=INK;ctx.beginPath();ctx.moveTo(tx,ty-11);ctx.lineTo(tx+8,ty);ctx.lineTo(tx,ty+11);ctx.lineTo(tx-8,ty);ctx.closePath();ctx.fill();ctx.stroke();}
for(const f of FALLS){const fx=ox+worldToMap(f.x,size),fy=oy2+worldToMap(f.z,size);ctx.fillStyle='#53e9ff';ctx.strokeStyle=INK;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(fx,fy-13);ctx.quadraticCurveTo(fx+10,fy+3,fx,fy+12);ctx.quadraticCurveTo(fx-10,fy+3,fx,fy-13);ctx.fill();ctx.stroke();ctx.fillStyle='#ffffff';ctx.font='600 15px system-ui,sans-serif';ctx.textAlign='center';ctx.fillText(f.name.toUpperCase(),fx,fy+30);}
camCone(ctx,px2,py2,58,view.camYaw??0);ctx.save();ctx.translate(px2,py2);ctx.rotate(Math.PI-view.heading);ctx.fillStyle='#ffffff';ctx.strokeStyle=INK;ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(9,10);ctx.lineTo(0,5);ctx.lineTo(-9,10);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
}
export {biomeAt};
