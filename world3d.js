/* VESTARA — 3D-мир на карте: города, машины, поезда, самолёты, армии, а в современности дроны и ракеты.
   Всё появляется при приближении карты. Нужен three.min.js (лежит рядом). Подключается после army.js. */
(function(){'use strict';
var T=window.THREE;if(!T){console.warn('[3D] three.js не загружен');return;}
var TL=.62,COS=Math.cos(TL),SIN=Math.sin(TL),D=3000;
var bd_,M=null,cv,rd,sc,cam,raf=0,t0=0,cw=0,ch=0,sig='',ownC={},ownT=-1,cities=[],C={},PL=[],TR=[],WR=[],DR=[],ST=[],FX=[],WP=[],spT=0,rails;
var UB=new T.BoxGeometry(1,1,1),UC=new T.CylinderGeometry(.5,.5,1,10).rotateX(Math.PI/2),US=new T.SphereGeometry(.5,8,6),MT={};
function mat(c,e){var k=c+(e?'e':'');return MT[k]||(MT[k]=e?new T.MeshBasicMaterial({color:c}):new T.MeshLambertMaterial({color:c}));}
function bx(g,w,d,h,c,x,y,z,e){var m=new T.Mesh(UB,mat(c,e));m.scale.set(w,d,h);m.position.set(x||0,y||0,(z||0)+h/2);g.add(m);return m;}
function cy(g,r,h,c,x,y,z){var m=new T.Mesh(UC,mat(c));m.scale.set(r*2,r*2,h);m.position.set(x||0,y||0,(z||0)+h/2);g.add(m);return m;}
function sp(g,r,c,x,y,z){var m=new T.Mesh(US,mat(c,1));m.scale.setScalar(r*2);m.position.set(x,y,z);g.add(m);return m;}
var GT={},WM={};
function tex(f,w,h){var c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);var t=new T.CanvasTexture(c);t.anisotropy=4;return t;}
function gmat(e){return GT[e]||(GT[e]=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:tex(function(x,w,h){var m=e===4,g=x.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
 g.addColorStop(0,m?'rgba(52,56,64,.8)':'rgba(70,64,52,.75)');g.addColorStop(.65,m?'rgba(52,56,64,.5)':'rgba(70,64,52,.45)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,w,h);
 x.strokeStyle=m?'rgba(190,195,205,.35)':'rgba(200,185,150,.3)';x.lineWidth=2;for(var i=1;i<10;i++){x.beginPath();x.moveTo(i*w/10,0);x.lineTo(i*w/10,h);x.moveTo(0,i*h/10);x.lineTo(w,i*h/10);x.stroke();}},256,256)}));}
function wmat(e,c,hc){var k=e+'|'+c+'|'+hc;return WM[k]||(WM[k]=new T.MeshLambertMaterial({map:tex(function(x,w,h){x.fillStyle='#'+('000000'+c.toString(16)).slice(-6);x.fillRect(0,0,w,h);var cl=e===4?4:3,rw=hc*2+2,i,j;
 for(i=0;i<cl;i++)for(j=0;j<rw;j++){x.fillStyle=Math.random()<.18?'#ffe9a0':e===4?'#243447':'#3b3a36';x.fillRect(i*w/cl+w/cl*.2,j*h/rw+h/rw*.2,w/cl*.55,h/rw*.5);}},64,128)}));}
function hs(s){var h=7;s=String(s);for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h;}
function rg(s){return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function era(){var y=parseInt(String(window.G&&G.date||'').slice(0,4),10);if(!y)y=({'1914':1914,'1936':1936,'1945':1945})[window.G&&G.scenario]||2024;return y<1925?1:y<1940?2:y<1990?3:4;}
function cen(n){try{var c=getCountryCenter(n);return c&&isFinite(c[0])?c:null;}catch(e){return null;}}
function col(n){try{return new T.Color(countryOwnColor(findCanonicalName(n))).getHex();}catch(e){return 0x888888;}}
function wars(){try{return G.strategicSystems.world.wars||[];}catch(e){return[];}}
function R(a,b){return a+Math.random()*(b-a);}

/* ---------- владелец города (цвет крыш) ---------- */
function ring(r,x,y){var c=false;for(var i=0,j=r.length-1;i<r.length;j=i++){var a=r[i],b=r[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;}
function hit(g,x,y){var P=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];return P.some(function(p){return ring(p[0],x,y)&&!p.slice(1).some(function(h){return ring(h,x,y);});});}
function ownCol(c){if(ownT!==G.turn){ownC={};ownT=G.turn;}if(ownC[c.n]!==undefined)return ownC[c.n];var r=-1;
 try{if(window.geoLayer){var ll=L.latLng(c.lat,c.lng);geoLayer.eachLayer(function(l){if(r>=0||!l.feature||!l.getBounds||!l.getBounds().contains(ll))return;if(hit(l.feature.geometry,c.lng,c.lat)&&l.options.fillColor)r=new T.Color(l.options.fillColor).getHex();});}}catch(e){}
 if(r<0)r=0xc8b070;return(ownC[c.n]=r);}

/* ---------- модели ---------- */
/* ---------- процедурный генератор городов: один слитый меш на город, окна через UV-атлас ---------- */
var FL=.5,TX,CM,TP=Math.PI*2;
function atlas(){if(!TX){TX=tex(function(x,w,h){x.fillStyle='#e9e6df';x.fillRect(0,0,w,h);x.fillStyle='#6f7f92';x.fillRect(16,14,32,34);x.fillStyle='#a9b8c8';x.fillRect(16,14,32,10);x.fillStyle='#d2cec4';x.fillRect(0,56,w,8);},64,64);TX.wrapS=TX.wrapT=T.RepeatWrapping;}return TX;}
function cmat(){return CM||(CM=new T.MeshLambertMaterial({map:atlas(),vertexColors:true,side:T.DoubleSide}));}
function GB(r){this.p=[];this.c=[];this.u=[];this.r=r;}
GB.prototype={
 k:function(h,j){var c=new T.Color(h),f=1+(this.r()-.5)*(j===undefined?.16:j);return[c.r*f,c.g*f,c.b*f];},
 t:function(a,b,c,k,ua,ub,uc){var v=[a,b,c],uu=[ua||[.1,.1],ub||[.1,.1],uc||[.1,.1]];for(var i=0;i<3;i++){this.p.push(v[i][0],v[i][1],v[i][2]);this.c.push(k[0],k[1],k[2]);this.u.push(uu[i][0],uu[i][1]);}},
 q:function(a,b,c,d,k,u,v){if(u){this.t(a,b,c,k,[0,0],[u,0],[u,v]);this.t(a,c,d,k,[0,0],[u,v],[0,v]);}else{this.t(a,b,c,k);this.t(a,c,d,k);}},
 box:function(x,y,z,w,d,h,a,k,rep){var s=Math.sin(a),co=Math.cos(a),hw=w/2,hd=d/2,i,C=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(function(q){return[x+q[0]*co-q[1]*s,y+q[0]*s+q[1]*co];});
  for(i=0;i<4;i++){var A=C[i],B=C[(i+1)%4],L=Math.hypot(B[0]-A[0],B[1]-A[1]);this.q([A[0],A[1],z],[B[0],B[1],z],[B[0],B[1],z+h],[A[0],A[1],z+h],k,rep?Math.max(1,Math.round(L*rep)):0,Math.max(1,Math.round(h/FL)));}
  this.q([C[0][0],C[0][1],z+h],[C[1][0],C[1][1],z+h],[C[2][0],C[2][1],z+h],[C[3][0],C[3][1],z+h],k);return C;},
 gable:function(x,y,z,w,d,rh,a,kr,kw){var s=Math.sin(a),co=Math.cos(a),hw=w/2,hd=d/2;function P(lx,ly,lz){return[x+lx*co-ly*s,y+lx*s+ly*co,z+lz];}
  this.q(P(-hw,-hd,0),P(hw,-hd,0),P(hw,0,rh),P(-hw,0,rh),kr);this.q(P(hw,hd,0),P(-hw,hd,0),P(-hw,0,rh),P(hw,0,rh),kr);this.t(P(-hw,hd,0),P(-hw,-hd,0),P(-hw,0,rh),kw);this.t(P(hw,-hd,0),P(hw,hd,0),P(hw,0,rh),kw);},
 pyr:function(x,y,z,w,d,h,a,k){var s=Math.sin(a),co=Math.cos(a),hw=w/2,hd=d/2,T0=[x,y,z+h];function P(lx,ly){return[x+lx*co-ly*s,y+lx*s+ly*co,z];}var C=[P(-hw,-hd),P(hw,-hd),P(hw,hd),P(-hw,hd)];for(var i=0;i<4;i++)this.t(C[i],C[(i+1)%4],T0,k);},
 lathe:function(x,y,z,pr,sg,k){for(var i=0;i<pr.length-1;i++){var r0=pr[i][0],z0=pr[i][1],r1=pr[i+1][0],z1=pr[i+1][1];for(var j=0;j<sg;j++){var a0=j/sg*TP,a1=(j+1)/sg*TP,c0=Math.cos(a0),s0=Math.sin(a0),c1=Math.cos(a1),s1=Math.sin(a1);
   this.q([x+r0*c0,y+r0*s0,z+z0],[x+r0*c1,y+r0*s1,z+z0],[x+r1*c1,y+r1*s1,z+z1],[x+r1*c0,y+r1*s0,z+z1],k);}}},
 fr:function(x,y,z,w0,w1,h,k,rep){var a=[[-1,-1],[1,-1],[1,1],[-1,1]],i;for(i=0;i<4;i++){var A=a[i],B=a[(i+1)%4];this.q([x+A[0]*w0/2,y+A[1]*w0/2,z],[x+B[0]*w0/2,y+B[1]*w0/2,z],[x+B[0]*w1/2,y+B[1]*w1/2,z+h],[x+A[0]*w1/2,y+A[1]*w1/2,z+h],k,rep?Math.round(w0*rep):0,Math.max(1,Math.round(h/FL)));}},
 poly:function(pts,z,k){var cx=0,cy=0,n=pts.length,i;pts.forEach(function(p){cx+=p[0]/n;cy+=p[1]/n;});for(i=0;i<n;i++)this.t([cx,cy,z],[pts[i][0],pts[i][1],z],[pts[(i+1)%n][0],pts[(i+1)%n][1],z],k);},
 rib:function(x1,y1,x2,y2,w,z,k){var dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy)||1,nx=-dy/l*w/2,ny=dx/l*w/2;this.q([x1-nx,y1-ny,z],[x2-nx,y2-ny,z],[x2+nx,y2+ny,z],[x1+nx,y1+ny,z],k);},
 disc:function(x,y,rad,z,k,n){var p=[],i;for(i=0;i<(n||12);i++)p.push([x+Math.cos(i/(n||12)*TP)*rad,y+Math.sin(i/(n||12)*TP)*rad]);this.poly(p,z,k);},
 mesh:function(){var g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(this.p),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array(this.c),3));g.setAttribute('uv',new T.BufferAttribute(new Float32Array(this.u),2));g.computeVertexNormals();var m=new T.Mesh(g,cmat());m.userData.own=1;return m;}};
var MEGA={'Москва':1,'Лондон':1,'Париж':1,'Берлин':1,'Нью-Йорк':1,'Токио':1,'Пекин':1,'Шанхай':1,'Стамбул':1,'Санкт-Петербург':1,'Каир':1,'Мехико':1,'Сан-Паулу':1,'Мумбаи':1,'Дели':1,'Чикаго':1,'Вена':1,'Лос-Анджелес':1,'Буэнос-Айрес':1,'Калькутта':1};
function tier(c){return MEGA[c.n]?3:c.cap?2:(hs(c.n)%3?1:0);}
var PW={1:[0xd8c8a8,0xc9b48c,0xb8a58a,0xcdb59a,0xa89478,0x9a5b45],2:[0xd2c6ae,0xc2b69e,0xb4aa96,0xcdbfa4,0xa39a88,0x95604c],3:[0xb8b4aa,0xa6a095,0xc2b9a5,0x9aa0a0,0xaaa59a],4:[0xc9ced3,0xaab2ba,0xd5cfc4,0xb8b0a3,0xbcc4cc]},
 PR={1:[0xa5532f,0x8f4a30,0x6c5a52,0x7a7a80],2:[0x9a5033,0x7d4a38,0x6c6a6a],3:[0x6e6a66,0x8a8580,0x5c5a58],4:[0x6e6a66,0x8a8580,0x5c5a58]},GL=[0x7f98ab,0x8fb0c8,0x6f8ea8,0x9bb0c0];
function pk(a,r){return a[(r()*a.length)|0];}
function mkCity(c,e,lod){var r=rg(hs(c.n)),tr=tier(c),Rr=[14,22,32,48][tr],B=new GB(r),i,j,ang=r()*TP,ca=Math.cos(ang),sa=Math.sin(ang),rad=(e<=3&&c.lng>-30)||tr<2,nz=[r()*9,r()*9,r()*9],W=PW[e],RF=PR[e],hi=lod>=1,hh=lod>=2,
 rl=r()*TP,rc=Math.cos(rl),rs=Math.sin(rl),ro=(r()-.5)*Rr*.5,ia=r()*TP,iw=.9+r()*.8,parks=[],sp=[],paths=[],blocks=[],bnd=[],rings=[],road=B.k(e<=2?0x6d675d:0x47474a,.03),SW=0xb0aa9c;
 function fn(x,y){return(Math.sin(x*.21+nz[0])+Math.sin(y*.19+nz[1])+Math.sin((x+y)*.13+nz[2]))/3;}
 function inPark(x,y,m){return parks.some(function(p){return Math.hypot(x-p[0],y-p[1])<p[2]+m;});}
 function dR(x,y){return Math.abs(-x*rs+y*rc-ro);}
 for(i=0;i<tr+2;i++){var pa=r()*TP,pd=(.25+r()*.55)*Rr;parks.push([Math.cos(pa)*pd,Math.sin(pa)*pd,2+r()*(2+tr)]);}
 /* --- каркас кварталов --- */
 var gs=6.4;
 if(rad){var ns=5+tr*2,step=5;for(i=0;i<ns;i++)sp.push((i+r()*.5)/ns*TP);
  for(var rho=step*.9;rho<Rr*1.35;rho+=step*(rho<Rr*.3?1:1.12)){var st=step*(rho<Rr*.3?1:1.12),m=Math.max(5,Math.round(TP*rho/6.2));rings.push([rho,st]);
   for(j=0;j<m;j++){var th=(j+.5+(r()-.5)*.3)/m*TP,bad=sp.some(function(s){var q=((th-s)%TP+TP)%TP;return Math.min(q,TP-q)*rho<1.9;}),x=rho*Math.cos(th),y=rho*Math.sin(th);
    if(bad||rho>Rr*(1+.35*fn(x,y)))continue;blocks.push({x:x,y:y,w:Math.min(6.2,Math.max(2.6,TP*rho/m-1.5)),d:st-1.4,a:th+Math.PI/2});bnd.push([rho,st,j/m*TP]);}}
  sp.forEach(function(s){paths.push([s,0]);});}
 else{var n=Math.ceil(Rr*1.4/gs);for(i=-n;i<=n;i++)for(j=-n;j<=n;j++){var X=i*gs,Y=j*gs,x2=X*ca-Y*sa,y2=X*sa+Y*ca;if(Math.hypot(x2,y2)>Rr*(1+.35*fn(x2,y2)))continue;blocks.push({x:x2,y:y2,w:gs-1.5,d:gs-1.5,a:ang});}
  for(i=-n;i<=n;i++){paths.push([ang,(i+.5)*gs,i%4===0?2.4:1.5]);paths.push([ang+Math.PI/2,(i+.5)*gs,i%4===0?2.4:1.5]);}}
 function fls(core,d){var t=r();if(e===1)return core?3+(t*3|0):2+(t*3|0);if(e===2)return core?(t<.12&&tr>=2?9+(r()*6|0):4+(t*4|0)):3+(t*3|0);if(e===3)return core?(t<.1&&tr>=2?10+(r()*10|0):5+(t*4|0)):4+(t*5|0);
  return core?(tr>=3?8+(Math.pow(Math.max(0,1-d/.3),1.5)*38*t|0):tr===2?6+(t*t*20|0):4+(t*8|0)):(tr>=2?4+(t*10|0):3+(t*5|0));}
 function pt(core){var t=r();if(e<=2)return core?(t<.3?0:t<.55?1:t<.7?2:t<.85?3:t<.93?6:5):(t<.45?0:t<.65?1:t<.8?3:t<.9?2:4);if(e===3)return t<.4?0:t<.55?1:t<.88?7:8;return core?(t<.5?9:t<.75?1:7):(t<.5?9:t<.8?7:0);}
 /* --- здания: 10 архетипов x палитры x высоты x формы крыш --- */
 function bld(t,x,y,w,d,a,fl){var h=fl*FL,wc=B.k(pk(W,r)),rf=B.k(pk(RF,r)),z=.2+h,lw=Math.max(w,d),sw=Math.min(w,d),al=w>=d?a:a+1.5708,co=Math.cos(a),si=Math.sin(a),k;
  if(t===9){B.box(x,y,.2,w,d,h,a,B.k(pk(GL,r),.08),2.2);B.box(x,y,z,w*.6,d*.6,.5,a,B.k(0x70767d),0);return;}
  B.box(x,y,.2,w,d,h,a,wc,1.2);
  if(t===7||t===8){B.box(x,y,z,w,d,.12,a,B.k(0x5c5a58),0);if(t===8||r()<.4)B.box(x+w*.2*co,y+w*.2*si,z+.12,1,.8,.6,a,B.k(0x6e6a66),0);return;}
  if(t===1||t===4)B.pyr(x,y,z,w*1.04,d*1.04,sw*(t===4?.55:.5),a,rf);
  else if(t===5){B.gable(x,y,z,lw,sw,sw*.35,al,rf,wc);if(hh)for(k=0;k<4;k++){var cx=(k-1.5)*w*.22,cy2=-d/2-.35;B.lathe(x+cx*co-cy2*si,y+cx*si+cy2*co,.2,[[.2,0],[.17,h*.9]],6,B.k(0xe4dfd2,.03));}}
  else if(t===6){B.gable(x,y,z,lw,sw,sw*.4,al,rf,wc);B.gable(x,y,z-.05,sw*.8,sw*.8,sw*.5,al+1.5708,rf,wc);}
  else B.gable(x,y,z,lw,sw,sw*(e===1?.55:.45),al,rf,wc);
  if(t===2){var tx=x+(w/2-.35)*co-(d/2-.35)*si,ty=y+(w/2-.35)*si+(d/2-.35)*co;B.lathe(tx,ty,.2,[[.4,0],[.4,h+.9],[.55,h+.9],[0,h+2.4]],7,B.k(0xcfc3a8,.05));}
  if(hh){for(k=1;k<fl&&fl>=3;k+=2)B.box(x+(d/2+.12)*si,y-(d/2+.12)*co,.2+k*FL,w*.55,.28,.07,a,B.k(0xcfc9ba,.04),0);
   if(e<=3&&r()<.6)B.box(x+lw*.25*Math.cos(al),y+lw*.25*Math.sin(al),z+sw*.2,.35,.35,.9,0,B.k(0x7a3b2c),0);}}
 /* квартал: периметральная застройка по краям + двор */
 function perim(b,core,d){var al=b.a,co=Math.cos(al),si=Math.sin(al),f0=fls(core,d),bdp=Math.min(2.2,b.d*.44),s,xx,lx,ly,w,px,py,fl;
  B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,al,B.k(SW,.05),0);
  if(f0>=9||(e===4&&core&&tr>=2&&f0>=8)){tower(b.x,b.y,b.w*.75,b.d*.75,al,f0);return;}
  B.box(b.x,b.y,.27,b.w-.1,b.d-bdp*2,.02,al,B.k(r()<.5?0x7d8a60:0x8d887a,.1),0);
  for(s=-1;s<=1;s+=2){ly=s*(b.d/2-bdp/2);xx=-b.w/2;while(xx<b.w/2-.7){w=Math.min(1.3+r()*1.3,b.w/2-xx);lx=xx+w/2;px=b.x+lx*co-ly*si;py=b.y+lx*si+ly*co;fl=Math.max(2,f0+(r()<.25?1:0)-(r()<.2?1:0));bld(pt(core),px,py,w-.08,bdp,al,fl);xx+=w;}}
  if(b.d>3.8&&b.w>3.2)for(s=-1;s<=1;s+=2){lx=s*(b.w/2-bdp/2);xx=-b.d/2+bdp;while(xx<b.d/2-bdp-.7){w=Math.min(1.3+r()*1.3,b.d/2-bdp-xx);ly=xx+w/2;px=b.x+lx*co-ly*si;py=b.y+lx*si+ly*co;bld(pt(core),px,py,w-.08,bdp,al+1.5708,Math.max(2,f0));xx+=w;}}
  if(hh&&b.d>3.4)for(s=0;s<2;s++)B.lathe(b.x+(r()-.5)*b.w*.5*co,b.y+(r()-.5)*b.w*.5*si,.3,[[.5,0],[.35,.9],[0,2]],5,B.k(0x3f6e34,.3));}
 function subur(b,d){var al=b.a,co=Math.cos(al),si=Math.sin(al);if(r()<(d-.62)*1.3)return;B.box(b.x,b.y,.2,b.w+.4,b.d+.4,.04,al,B.k(0x86a063,.12),0);
  var rn=hi&&b.d>3.4?2:1,s,xx,w,ly,lx;for(s=0;s<rn;s++){ly=rn===2?(s?1:-1)*b.d*.27:0;xx=-b.w/2+.6;while(xx<b.w/2-.6){w=1.2+r()*.7;if(r()<.85){lx=xx+w/2;bld(r()<.8?0:4,b.x+lx*co-ly*si,b.y+lx*si+ly*co,w,1.2+r()*.5,al,2+(r()<.25?1:0));}
   if(hh&&r()<.5)B.lathe(b.x+(xx+w+.3)*co-ly*si,b.y+(xx+w+.3)*si+ly*co,.24,[[.5,0],[.35,.9],[0,2]],5,B.k(0x3f6e34,.3));xx+=w+.5+r()*.5;}}}
 function church(b){var al=b.a,k0=B.k(0xd8cfb8,.05),co=Math.cos(al),si=Math.sin(al),tx=b.x-b.w*.3*co,ty=b.y-b.w*.3*si;B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,al,B.k(SW,.04),0);B.box(b.x,b.y,.27,b.w*.55,b.d*.45,3.2,al,k0,1);B.gable(b.x,b.y,3.47,b.w*.55,b.d*.45,1.2,al,B.k(0x7a4a38),k0);B.box(tx,ty,.27,1.2,1.2,6.5,al,k0,1);B.pyr(tx,ty,6.77,1.3,1.3,3,al,B.k(0x4a5a52));}
 function tower(x,y,w,d,a,fl){var h=fl*FL,gc=B.k(pk(GL,r),.1);B.box(x,y,.2,w*1.25,d*1.25,.3,a,B.k(0xaab2ba),0);
  if(e===4){B.box(x,y,.2,w,d,h*.7,a,gc,2.4);B.box(x,y,.2+h*.7,w*.72,d*.72,h*.22,a,gc,2.4);B.box(x,y,.2+h*.92,w*.45,d*.45,h*.08,a,gc,2.4);B.box(x,y,.2+h,w*.2,d*.2,.9,a,B.k(0x70767d),0);if(r()<.5)B.lathe(x,y,.2+h+.9,[[.12,0],[.06,3]],4,B.k(0xcccccc,0));}
  else{var wc=B.k(pk(W,r));B.box(x,y,.2,w,d,h*.55,a,wc,1.3);B.box(x,y,.2+h*.55,w*.75,d*.75,h*.25,a,wc,1.3);B.box(x,y,.2+h*.8,w*.5,d*.5,h*.2,a,wc,1.3);B.pyr(x,y,.2+h,w*.5,d*.5,2.2,a,B.k(0x5a6a5a));}}
 function indus(b){var k,nn=1+(r()*2|0);B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.05,b.a,B.k(0x77736c,.06),0);
  for(k=0;k<nn;k++){var hx=b.x+(r()-.5)*b.w*.5,hy=b.y+(r()-.5)*b.d*.5,w=b.w*.7,d=b.d*(.5+.2*r()),h=(2+r()*2)*FL*2,wc=B.k(r()<.5?0x8a5a48:0x9a9086);B.box(hx,hy,.2,w,d,h,b.a,wc,.7);
   if(e<=3)B.gable(hx,hy,.2+h,w,d,.7,b.a,B.k(0x6c6a68),wc);else B.box(hx,hy,.2+h,w*.9,d*.9,.15,b.a,B.k(0x5c5a58),0);}
  if(r()<.55)B.lathe(b.x+b.w*.3,b.y,.2,[[.45,0],[.3,6+r()*4],[.4,6.4+r()*4]],8,B.k(0x8a4a38,.1));if(e>=3&&hh&&r()<.5)B.lathe(b.x-b.w*.3,b.y,.2,[[1,0],[1,2],[0,2.3]],8,B.k(0xa0a4a8));}
 var chs={};for(i=0;i<1+tr*2;i++)chs[(r()*blocks.length*.7)|0]=1;
 blocks.forEach(function(b,ix){var x=b.x,y=b.y,d=Math.hypot(x,y)/Rr;if(d>1.45||inPark(x,y,1.2)||dR(x,y)<2.4)return;
  var core=d<.26+(tr>=2?.06:0),ind=e>=2&&tr>=1&&((Math.atan2(y,x)-ia+TP*2)%TP)<iw&&d>.42&&d<1.1;
  if(chs[ix]&&e<=3&&d<.9)return church(b);if(ind)return indus(b);if(d>.62||(tr===0&&d>.5))return subur(b,Math.max(d,.62));
  if(!hi){B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,b.a,B.k(SW,.05),0);bld(pt(core),b.x,b.y,b.w,b.d*.85,b.a,fls(core,d)+1);}else perim(b,core,d);});
 /* --- окраины: хутора, поля, деревья — плавный переход в сельскую местность --- */
 for(i=0;i<Rr*1.3;i++){var fa=r()*TP,fd=Rr*(1.1+r()*.8),fx=Math.cos(fa)*fd,fy=Math.sin(fa)*fd,fq=r();if(dR(fx,fy)<3)continue;
  if(fq<.3){bld(0,fx,fy,1.8,1.3,fa,2);B.box(fx+2,fy,.2,2.4,1.6,1.2,fa,B.k(0x8a6a4a),.6);B.gable(fx+2,fy,1.4,2.4,1.6,.8,fa,B.k(0x6a4a3a),B.k(0x8a6a4a));if(hi)B.disc(fx,fy,2.4,.14,B.k(0x9c8f6a,.1),8);}
  else if(hi&&fq<.75)B.box(fx,fy,.1,4+r()*6,3+r()*4,.04,fa,B.k(pk([0xb9a86a,0x8aa05a,0x9c8f5a,0xa8b070],r),.1),0);
  else if(hh)B.lathe(fx,fy,.1,[[.6,0],[.4,1.2],[0,2.6]],5,B.k(0x3f6e34,.3));}
 /* --- улицы (брусчатка/асфальт), железная дорога, вокзал, площадь, парки --- */
 if(hi){var L0=Rr*1.5;B.rib(-rs*ro-rc*L0,rc*ro-rs*L0,-rs*ro+rc*L0,rc*ro+rs*L0,1.7,.15,B.k(0x6a6258,.05));
  [-.5,.5].forEach(function(o){B.rib(-rs*(ro+o)-rc*L0,rc*(ro+o)-rs*L0,-rs*(ro+o)+rc*L0,rc*(ro+o)+rs*L0,.14,.19,B.k(0xb8b0a8,0));});
  var stt=(r()-.5)*Rr*.3,sx=-rs*ro+rc*stt,sy=rc*ro+rs*stt;B.box(sx-rs*3.2,sy+rc*3.2,.2,9,3,2.4,rl,B.k(0xcfc2a8),.9);B.gable(sx-rs*3.2,sy+rc*3.2,2.6,9,3,1.2,rl,B.k(0x6e7a80),B.k(0xcfc2a8));B.rib(sx-rc*5,sy-rs*5,sx+rc*5,sy+rs*5,1.1,.18,B.k(0xaaa294,.05));
  B.box(-rs*ro+rc*Rr*.55-rs*3,rc*ro+rs*Rr*.55+rc*3,.2,6,3,1.4,rl,B.k(0x8a5a48),.8);
  bnd.forEach(function(q){var th=q[2],c0=Math.cos(th),s0=Math.sin(th),r0=q[0]-q[1]/2,r1=q[0]+q[1]/2;B.rib(c0*r0,s0*r0,c0*r1,s0*r1,1.1,.12,road);});
  rings.forEach(function(q){var rr=q[0]+q[1]/2,a0,a1;for(j=0;j<32;j++){a0=j/32*TP;a1=(j+1)/32*TP;B.rib(rr*Math.cos(a0),rr*Math.sin(a0),rr*Math.cos(a1),rr*Math.sin(a1),1.5,.12,road);}});
  sp.forEach(function(s){B.rib(0,0,Math.cos(s)*Rr*1.4,Math.sin(s)*Rr*1.4,2.2,.13,road);});
  if(!rad)paths.forEach(function(p){var A=p[0],o=p[1],cA=Math.cos(A),sA=Math.sin(A),Lg=Rr*1.45;B.rib(-cA*Lg-sA*o,-sA*Lg+cA*o,cA*Lg-sA*o,sA*Lg+cA*o,p[2],.12,road);});
  B.disc(0,0,tr>=2?5.5:3.8,.3,B.k(0xbdb6a4,.04),10);
  parks.forEach(function(p){B.disc(p[0],p[1],p[2],.23,B.k(0x6f8f4a,.12),12);var nt=hh?Math.round(p[2]*p[2]*.8):Math.round(p[2]*.8),k;
   for(k=0;k<nt;k++){var ta=r()*TP,td=Math.sqrt(r())*p[2]*.9;B.lathe(p[0]+Math.cos(ta)*td,p[1]+Math.sin(ta)*td,.2,[[.55,0],[.4,1.1],[0,2.3]],5,B.k(0x3f6e34,.3));}});}
 /* --- достопримечательности --- */
 var kind=({'Париж':'eiffel','Лондон':'clock','Москва':'onion','Берлин':e>=3?'tv':'cath','Вашингтон':'obelisk'})[c.n]||(tr>=2?['cath','palace','clock','obelisk'][hs(c.n+'l')%4]:'church'),sc_=tr>=2?1:.7,k0=B.k(0xd8cfb8,.05);
 if(kind==='eiffel'){B.fr(0,0,.2,8,2.6,13,B.k(0x6b5b4a,.04),0);B.fr(0,0,13.2,2.6,1,7,B.k(0x6b5b4a,.04),0);B.lathe(0,0,20.2,[[.4,0],[.12,5]],6,B.k(0x6b5b4a,0));}
 else if(kind==='clock'){B.box(0,0,.2,2.4,2.4,13,0,k0,.9);B.pyr(0,0,13.2,2.8,2.8,3.5,0,B.k(0x5a6a5a));B.box(-6,0,.2,12,3.2,3,0,k0,1.2);B.gable(-6,0,3.2,12,3.2,1.2,0,B.k(0x6a727a),k0);}
 else if(kind==='obelisk'){B.fr(0,0,.2,1.8,.9,16,B.k(0xf0ede4,0),0);B.pyr(0,0,16.2,.9,.9,1.3,0,B.k(0xf0ede4,0));B.box(7,0,.2,9,4,3,0,k0,1);B.lathe(7,0,3.2,[[2.2,0],[2.2,.5],[1.6,1.6],[.5,2.6],[0,3]],10,B.k(0xe8e4da,0));}
 else if(kind==='tv'){B.lathe(0,0,.2,[[.7,0],[.5,13],[.9,14],[2.3,16],[2.3,17.4],[.5,18.5],[.12,28]],8,B.k(0xcfd2d6,0));}
 else if(kind==='palace'){B.box(0,0,.2,16*sc_,4.4,3,0,k0,1.1);B.gable(0,0,3.2,16*sc_,4.4,1.3,0,B.k(0x5d7a68),k0);B.lathe(0,0,3.2,[[1.8,0],[1.8,.4],[1.3,1.8],[.4,2.8],[0,3.2]],10,B.k(0x5d8a6a,0));}
 else if(kind==='church'){B.box(0,0,.2,4,2,2,0,k0,1);B.gable(0,0,2.2,4,2,1,0,B.k(0x8f4a30),k0);B.box(-2.4,0,.2,1.3,1.3,5,0,k0,1);B.pyr(-2.4,0,5.2,1.3,1.3,2.4,0,B.k(0x5a6a5a));}
 else{var on_=kind==='onion',cols=on_?[0xd4af37,0x3a6ab0,0xb03a3a,0x3a8a4a,0xd4af37]:[0x5d8a6a];B.box(0,0,.2,7*sc_,7*sc_,3.4,0,k0,.9);
  [[0,0],[2.4,2.4],[-2.4,2.4],[2.4,-2.4],[-2.4,-2.4]].forEach(function(q,k){if(!on_&&k>0)return;var s=k?.7:1;B.lathe(q[0]*sc_,q[1]*sc_,3.6,on_?[[.5*s,0],[1.1*s,.9],[.8*s,1.9],[0,3.3]]:[[2.6,0],[2.6,.4],[1.9,1.9],[.7,3],[0,3.5]],10,B.k(cols[k%cols.length],0));});
  if(!on_)[[3,3],[-3,3],[3,-3],[-3,-3]].forEach(function(q){B.box(q[0],q[1],.2,1.2,1.2,6.5,0,k0,1);B.pyr(q[0],q[1],6.7,1.2,1.2,2.2,0,B.k(0x5a6a5a));});}
 if(tr>=2&&kind!=='tv'&&kind!=='eiffel')B.disc(0,0,6,.22,B.k(0xcfc6b2,.04),10);
 var g=new T.Group();g.add(B.mesh());var CC=[0xdd3333,0x3399cc,0xeeeeee,0x333333,0xeeaa44,0x33aa55],nc=hh?(e===1?5:e===4?18:11):0,cars=[],cr;
 for(i=0;i<nc&&paths.length;i++){cr=new T.Group();bx(cr,2.2,1.1,.9,e===1?0x2a2a2a:CC[i%6],0,0,0);cr.u={s:(r()*2-1)*Rr*.9,v:(r()<.5?1:-1)*(3+r()*4),p:(r()*paths.length)|0,L:Rr*.9};g.add(cr);cars.push(cr);}
 g.userData.cars=cars;g.userData.paths=paths;return g;}
function freeCity(g){sc.remove(g);g.traverse(function(o){if(o.userData&&o.userData.own&&o.geometry)o.geometry.dispose();});}
function mkPlane(e,kind,c){var g=new T.Group();
 if(e===1){bx(g,7,1.2,1.2,c,0,0,0);bx(g,1.8,10,.25,0xd9cfae,.5,0,.2);bx(g,1.8,10,.25,0xd9cfae,.5,0,1.9);bx(g,1,4,.2,c,-3.3,0,.4);bx(g,1,.2,1.8,c,-3.3,0,.4);}
 else if(e<4){var w=kind==='b'?16:11;bx(g,8,1.5,1.5,c,0,0,0);bx(g,2.6,w,.35,c,.5,0,.4);bx(g,1.2,5,.25,c,-3.6,0,.5);bx(g,1.2,.25,2,c,-3.7,0,.5);cy(g,.6,.4,0x222222,4.1,0,.2);if(kind==='b'){cy(g,.5,2,0x333333,.5,4,0);cy(g,.5,2,0x333333,.5,-4,0);}}
 else{var big=kind==='c',cc=big?0xf2f2f2:c,L=big?14:9,a,b;bx(g,L,1.4,1.4,cc,0,0,0);
  a=bx(g,3.2,big?8:6,.25,cc,-.5,big?3.8:3,.3);a.rotation.z=.6;b=bx(g,3.2,big?8:6,.25,cc,-.5,big?-3.8:-3,.3);b.rotation.z=-.6;
  bx(g,1.6,4,.2,cc,-L/2+1,0,.5);bx(g,1.6,.25,2.2,big?0x3366cc:cc,-L/2+1,0,.5);}
 return g;}
function mkTrain(e,c){var g=new T.Group(),i;
 if(e<4){bx(g,6,2.2,2.2,0x1d1d1d,0,0,.4);var b=cy(g,1.2,5,0x2a2a2a,.5,0,1.2);b.rotation.y=Math.PI/2;cy(g,.5,2,0x111111,1.8,0,2.4);for(i=1;i<4;i++)bx(g,5,2,2,i%2?0x7a5233:c,-i*6.2,0,.4);}
 else{bx(g,9,2.2,2.2,0xf5f5f5,0,0,.4);bx(g,2.5,1.8,1.6,0xf5f5f5,5.2,0,.4);for(i=1;i<5;i++){bx(g,8,2.1,2.1,0xf5f5f5,-i*8.4,0,.4);bx(g,8,2.15,.5,c,-i*8.4,0,1.2);}}
 return g;}
function mkUnit(k,c,e){var g=new T.Group();
 if(k==='inf'){cy(g,.5,1.4,c,0,0,0);sp(g,.45,0xe8c39e,0,0,1.8);bx(g,1.4,.2,.2,0x222222,.6,.3,1);}
 else if(k==='tank'){bx(g,e===4?5:4.4,2.8,1.1,c,0,0,.3);bx(g,2.2,1.9,.9,c,-.2,0,1.4);bx(g,3.4,.4,.4,0x222222,2.2,0,1.6);bx(g,5,.5,.5,0x1a1a1a,0,1.5,0).scale.z=.7;bx(g,5,.5,.5,0x1a1a1a,0,-1.5,0).scale.z=.7;}
 else if(k==='cav'){bx(g,2.6,.9,1.2,0x6b4a2b,0,0,.6);bx(g,.8,.5,1,0x6b4a2b,1.5,0,1.4);cy(g,.45,1.2,c,0,0,1.8);}
 else{bx(g,3,1.6,.5,0x3a3a3a,0,0,.5);bx(g,3.6,.5,.5,0x222222,1.8,0,1.2).rotation.y=-.3;cy(g,.9,.3,0x222222,-.2,1,.4).rotation.x=Math.PI/2;}
 return g;}
function mkMis(kind){var g=new T.Group(),m;
 if(kind==='m'){m=cy(g,.7,7,0xeeeeee,0,0,0);m.rotation.y=Math.PI/2;m=new T.Mesh(new T.ConeGeometry(.7,2,8).rotateX(Math.PI/2),mat(0xcc3333));m.rotation.y=Math.PI/2;m.position.set(3.9,0,0);g.add(m);sp(g,1.1,0xff9922,-4.2,0,0);}
 else{bx(g,3,.5,.3,0x4a4f55,0,0,0);var a=bx(g,2.4,5,.2,0x4a4f55,-.6,2.2,0);a.rotation.z=.9;a=bx(g,2.4,5,.2,0x4a4f55,-.6,-2.2,0);a.rotation.z=-.9;sp(g,.5,0xff5522,-2,0,0);}
 return g;}
function mkQuad(){var g=new T.Group();bx(g,1.8,1.8,.6,0x2b2f36,0,0,0);var p=[[1.6,1.6],[-1.6,1.6],[1.6,-1.6],[-1.6,-1.6]];g.userData.rot=p.map(function(q){var r=cy(g,1,.12,0x888888,q[0],q[1],.5);return r;});g.userData.led=sp(g,.4,0xff2222,0,0,.2);return g;}

/* ---------- построение динамики ---------- */
function clear(a){a.forEach(function(o){sc.remove(o.g||o);if(o.s)sc.remove(o.s);if(o.t)sc.remove(o.t);});a.length=0;}
function warPts(){var W=[],p=window.G&&G.player&&cen(G.player),pc=p?col(G.player):0x3a9bb8;
 wars().slice(0,4).forEach(function(n){var q=cen(n);if(p&&q)W.push({n:n,p:p,q:q,f:[(p[0]+q[0])/2,(p[1]+q[1])/2],pc:pc,ec:col(n)});});
 (G.mapMarkers||[]).forEach(function(m){if(m&&(m.type==='unit'||m.type==='battle')){var c=cen(m.target);if(c&&p)W.push({n:'m'+m.target,p:p,q:c,f:c,pc:pc,ec:/^#[0-9a-f]{6}$/i.test(m.color||'')?new T.Color(m.color).getHex():0xcc3333});}});
 return W.slice(0,8);}
function build(){var e=era();clear(PL);clear(TR);clear(WR);clear(DR);clear(ST);clear(FX);if(rails){sc.remove(rails);rails=null;}
 WP=warPts();var w=WP.length>0,i,civ=e===1?2:e===2?5:e===3?4:10;
 var pc=[0x6b7a8f,0x8a6a4a,0xb03a3a,0x3a6aa0];
 for(i=0;i<civ&&cities.length;i++){var g=mkPlane(e,e===4?'c':'a',e===1?pc[i%4]:e===4?0xf2f2f2:[0x9aa6b3,0xcfd5da,0x8f9a6a][i%3]),p={g:g,k:1,a:null,b:null,t:Math.random(),v:R(1.6,2.6),c:1};pick(p);addP(p);}
 if(w){var n=e===1?4:e===2?6:e===3?10:8;for(i=0;i<n;i++){var W=WP[i%WP.length],mine=i%2===0,cc=mine?W.pc:W.ec,k=e===3&&i%3===0?'b':'f';
   var q={g:mkPlane(e,k,e===4?(mine?0x4a5058:0x3a3f46):cc),k:1,a:mine?W.p:W.q,b:mine?W.q:W.p,t:Math.random(),v:R(2.2,3.4),W:W,mine:mine};addP(q);}}
 var by={};cities.forEach(function(c){(by[c.cn]=by[c.cn]||[]).push(c);});var pts=[];
 Object.keys(by).forEach(function(k){var L=by[k];if(L.length<2)return;var a=L.filter(function(c){return c.cap;})[0]||L[0],b=null,bd=1e9;L.forEach(function(c){if(c===a)return;var d=Math.hypot(c.lat-a.lat,c.lng-a.lng);if(d<bd&&d>.3){bd=d;b=c;}});
  if(!b||bd>25)return;var tr={g:mkTrain(e,ownCol(a)),a:a,b:b,t:Math.random(),dir:1,v:e===4?1.3:.7,L:bd};sc.add(tr.g);TR.push(tr);pts.push(a,b);});
 if(TR.length){var geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(new Float32Array(TR.length*6),3));rails=new T.LineSegments(geo,new T.LineBasicMaterial({color:0x2a2420}));rails.frustumCulled=false;sc.add(rails);}
 WP.forEach(function(W){var g=new T.Group(),r=rg(hs(W.n)),sd=[[W.pc,-1],[W.ec,1]],j;
  sd.forEach(function(s){for(j=0;j<9;j++){var k=j<5?'inf':e===1?(j<7?'cav':'art'):(j<8?'tank':'art'),u=mkUnit(k,s[0],e);u.position.set(s[1]*(8+r()*9),(r()-.5)*22,0);u.rotation.z=s[1]>0?Math.PI:0;g.add(u);}});
  g.userData.fl=[];for(j=0;j<5;j++)g.userData.fl.push(sp(g,1.1,0xffaa33,(r()-.5)*16,(r()-.5)*20,2));
  sc.add(g);WR.push({g:g,W:W});
  if(e===4){for(j=0;j<2;j++){var q=mkQuad();sc.add(q);DR.push({g:q,W:W,ph:r()*6.28,w:R(.5,.9)});}}});}
function addP(p){var s=new T.Mesh(UB,new T.MeshBasicMaterial({color:0,transparent:true,opacity:.25}));s.scale.set(8,5,.1);p.s=s;sc.add(s);sc.add(p.g);PL.push(p);}
function pick(p){var c=cities[(Math.random()*cities.length)|0],d=cities[(Math.random()*cities.length)|0];p.a=[c.lat,c.lng];p.b=[d.lat,d.lng];}

/* ---------- кадр ---------- */
function pt(la,ln){var p=M.latLngToContainerPoint([la,ln]);return[p.x,-p.y/COS];}
function put(o,la,ln,k,z){var q=pt(la,ln);o.position.set(q[0],q[1],z||0);o.scale.setScalar(k);return q;}
function strike(kind){var W=WP[(Math.random()*WP.length)|0];if(!W)return;var mine=Math.random()<.4,from=mine?W.p:W.q,to=mine?W.q:W.p,tg=cities.filter(function(c){return Math.hypot(c.lat-to[0],c.lng-to[1])<7;}),c=tg[(Math.random()*tg.length)|0],g=mkMis(kind);
 sc.add(g);var tl=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:kind==='m'?0xffcc88:0xaaaaaa,transparent:true,opacity:.8}));tl.frustumCulled=false;sc.add(tl);
 ST.push({g:g,t:tl,a:[from[0]+R(-.5,.5),from[1]+R(-.5,.5)],b:c?[c.lat,c.lng]:[to[0]+R(-1,1),to[1]+R(-1,1)],u:0,dur:kind==='m'?6:11,H:kind==='m'?60:18,tr:[],kind:kind});}
function boom(la,ln){var m=new T.Mesh(US,new T.MeshBasicMaterial({color:0xff8822,transparent:true,opacity:.95}));sc.add(m);FX.push({g:m,la:la,ln:ln,u:0});}
function bad(e){console.error('[3D]',e);if(bd_)bd_.textContent='3D ошибка: '+(e&&e.message||e);bd_&&(bd_.style.color='#ff8080');}
function frame(ts){raf=requestAnimationFrame(frame);try{draw(ts);}catch(e){bad(e);}}
function draw(ts){var dt=Math.min(.1,(ts-t0)/1000||0);t0=ts;if(!M||!window.G||!G.player)return;
 var ct=M.getContainer(),w=ct.clientWidth,h=ct.clientHeight;if(w!==cw||h!==ch){cw=w;ch=h;rd.setSize(w,h);cam.left=-w/2;cam.right=w/2;cam.top=h/2;cam.bottom=-h/2;var Yc=-h/(2*COS);cam.position.set(w/2,Yc-D*SIN,D*COS);cam.lookAt(w/2,Yc,0);cam.updateProjectionMatrix();}
 var z=M.getZoom(),mp=156543.03*Math.cos(M.getCenter().lat*Math.PI/180)/Math.pow(2,z),k=250/mp,kv=Math.min(2.4,Math.max(.8,k*3)),kw=Math.min(4,Math.max(1.3,k*3.5)),e=era(),bd=M.getBounds().pad(.25),tt=ts/1000,bb=3,lod=z<9?0:z<11?1:2,i;
 /* города и машины */
 for(i=0;i<cities.length;i++){var c=cities[i],on=z>=7&&bd.contains([c.lat,c.lng]),g=C[c.n];
  if(!on){if(g)g.visible=false;continue;}
  if(!g||g.userData.era!==e||g.userData.t!==G.turn||g.userData.lod!==lod){if(bb<=0){if(!g)continue;}else{bb--;if(g)freeCity(g);g=C[c.n]=mkCity(c,e,lod);g.userData.era=e;g.userData.t=G.turn;g.userData.lod=lod;sc.add(g);}}
  g.visible=true;put(g,c.lat,c.lng,k,0);var cs=g.userData.cars,ph=g.userData.paths;for(var j=0;j<cs.length;j++){var q=cs[j],u=q.u;q.visible=z>=9;if(!q.visible)continue;u.s+=u.v*dt;if(u.s>u.L)u.s=-u.L;if(u.s<-u.L)u.s=u.L;
  var pa=ph[u.p],A=pa[0],o=pa[1];q.position.set(Math.cos(A)*u.s-Math.sin(A)*o,Math.sin(A)*u.s+Math.cos(A)*o,.25);q.rotation.z=A+(u.v<0?3.1416:0);q.scale.setScalar(Math.min(8,Math.max(.8,k*.9))/k);}}
 /* поезда */
 var arr=rails&&rails.geometry.attributes.position.array;
 TR.forEach(function(r,ix){var on=z>=7&&(bd.contains([r.a.lat,r.a.lng])||bd.contains([r.b.lat,r.b.lng]));r.g.visible=on;if(arr){arr.fill(0,ix*6,ix*6+6);}if(!on)return;
  r.t+=r.dir*r.v*dt/r.L;if(r.t>1){r.t=1;r.dir=-1;}if(r.t<0){r.t=0;r.dir=1;}
  var A=pt(r.a.lat,r.a.lng),B=pt(r.b.lat,r.b.lng),X=A[0]+(B[0]-A[0])*r.t,Y=A[1]+(B[1]-A[1])*r.t;r.g.position.set(X,Y,0);r.g.scale.setScalar(kv*1.3);r.g.rotation.z=Math.atan2(B[1]-A[1],B[0]-A[0])+(r.dir<0?Math.PI:0);
  if(arr){arr[ix*6]=A[0];arr[ix*6+1]=A[1];arr[ix*6+3]=B[0];arr[ix*6+4]=B[1];}});
 if(rails){rails.visible=z>=7;rails.geometry.attributes.position.needsUpdate=true;}
 /* самолёты */
 PL.forEach(function(p){var vis=z>=7;p.g.visible=p.s.visible=vis;if(!vis)return;var L=Math.hypot(p.b[0]-p.a[0],p.b[1]-p.a[1])||1;p.t+=p.v*dt/L;
  if(p.t>=1){p.t=0;if(p.W){var t=p.a;p.a=p.b;p.b=t;}else{p.a=p.b;var d=cities[(Math.random()*cities.length)|0];p.b=[d.lat,d.lng];}}
  var f=function(t){return[p.a[0]+(p.b[0]-p.a[0])*t,p.a[1]+(p.b[1]-p.a[1])*t];},P=f(p.t),P2=f(Math.min(1,p.t+.02)),A=pt(P[0],P[1]),B=pt(P2[0],P2[1]),al=(8+16*Math.sin(Math.PI*p.t))*kv*p.k;
  p.g.position.set(A[0],A[1],al);p.g.scale.setScalar(kv*p.k);p.g.rotation.z=Math.atan2(B[1]-A[1],B[0]-A[0]);p.s.position.set(A[0],A[1],.2);p.s.scale.set(8*kv*p.k,5*kv*p.k,.1);p.s.rotation.z=p.g.rotation.z;});
 /* армии */
 WR.forEach(function(r){var on=z>=7;r.g.visible=on;if(!on)return;put(r.g,r.W.f[0],r.W.f[1],kw,0);r.g.userData.fl.forEach(function(m){m.visible=Math.random()<.07;});});
 /* дроны и ракеты (современность, только война) */
 DR.forEach(function(d){var on=z>=7;d.g.visible=on;if(!on)return;var la=d.W.f[0]+.9*Math.sin(tt*d.w+d.ph),ln=d.W.f[1]+1.4*Math.cos(tt*d.w+d.ph);put(d.g,la,ln,kv*1.6,16*kv);d.g.userData.rot.forEach(function(r){r.rotation.z=tt*30;});d.g.userData.led.visible=Math.floor(tt*2)%2===0;});
 if(e===4&&WP.length&&z>=7){spT-=dt;if(spT<=0){spT=R(2,4.5);strike(Math.random()<.55?'m':'d');}}
 for(i=ST.length-1;i>=0;i--){var s=ST[i];s.u+=dt/s.dur;var tf=Math.min(1,s.u),la=s.a[0]+(s.b[0]-s.a[0])*tf,ln=s.a[1]+(s.b[1]-s.a[1])*tf,Q=pt(la,ln),zz=s.H*Math.sin(Math.PI*tf)*kv*.6,
   Q2=pt(s.a[0]+(s.b[0]-s.a[0])*Math.min(1,tf+.02),s.a[1]+(s.b[1]-s.a[1])*Math.min(1,tf+.02));
  s.g.position.set(Q[0],Q[1],zz);s.g.scale.setScalar(kv*1.3);s.g.rotation.z=Math.atan2(Q2[1]-Q[1],Q2[0]-Q[0]);
  s.tr.push(Q[0],Q[1],zz);if(s.tr.length>45)s.tr.splice(0,3);s.t.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(s.tr),3));s.t.geometry.setDrawRange(0,s.tr.length/3);
  if(s.u>=1){boom(s.b[0],s.b[1]);sc.remove(s.g);sc.remove(s.t);s.t.geometry.dispose();ST.splice(i,1);}}
 for(i=FX.length-1;i>=0;i--){var f2=FX[i];f2.u+=dt/1.1;var P3=pt(f2.la,f2.ln);f2.g.position.set(P3[0],P3[1],4*kv);f2.g.scale.setScalar(Math.max(.1,Math.sin(Math.min(1,f2.u)*Math.PI*.8)*26*kv));f2.g.material.opacity=Math.max(0,1-f2.u);
  if(f2.u>=1){sc.remove(f2.g);f2.g.material.dispose();FX.splice(i,1);}}
 rd.render(sc,cam);}

/* ---------- жизненный цикл ---------- */
function load(){cities=[];try{Object.keys(CITIES_DATA).forEach(function(cn){CITIES_DATA[cn].forEach(function(c){cities.push({n:c.name,lat:c.lat,lng:c.lng,cap:!!c.capital,cn:cn});});});}catch(e){}}
function detach(){if(raf)cancelAnimationFrame(raf);raf=0;if(cv&&cv.parentNode)cv.parentNode.removeChild(cv);try{rd&&rd.dispose();}catch(e){}M=null;rd=null;C={};PL=[];TR=[];WR=[];DR=[];ST=[];FX=[];rails=null;sig='';cw=ch=0;}
function attach(m){M=m;cv=document.createElement('canvas');cv.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;z-index:450;pointer-events:none;display:none';m.getContainer().appendChild(cv);bd_=document.createElement('div');bd_.style.cssText='position:absolute;left:8px;bottom:8px;z-index:460;font:10px system-ui;color:#9fd;background:rgba(0,0,0,.45);padding:2px 6px;border-radius:4px;pointer-events:none';bd_.textContent='3D: ожидание';m.getContainer().appendChild(bd_);
 rd=new T.WebGLRenderer({canvas:cv,alpha:true,antialias:true});rd.setPixelRatio(Math.min(2,window.devicePixelRatio||1));rd.setClearColor(0,0);
 sc=new T.Scene();cam=new T.OrthographicCamera(-1,1,1,-1,1,9000);sc.add(new T.HemisphereLight(0xdfe8ff,0x4a4a40,.95));var dl=new T.DirectionalLight(0xfff2d8,.7);dl.position.set(-.5,-.4,.8);sc.add(dl);
 m.on('zoomstart',function(){cv.style.display='none';});m.on('zoomend',chk);if(!cities.length)load();}
function chk(){if(!M||!cv)return;var on=M.getZoom()>=7&&window.G&&G.player;cv.style.display=on?'block':'none';if(on&&!raf){t0=performance.now();raf=requestAnimationFrame(frame);}if(!on&&raf){cancelAnimationFrame(raf);raf=0;}}
setInterval(function(){try{var m=window.map;if(!m||!window.L||!window.G||!G.player){if(M)detach();return;}
 if(m!==M){if(M)detach();attach(m);}chk();if(bd_&&bd_.style.color!=='rgb(255, 128, 128)')bd_.textContent='3D: зум '+M.getZoom()+(M.getZoom()<7?' (приблизьте до 7)':' · городов '+cities.length);
 var s=era()+'|'+G.player+'|'+wars().join(',')+'|'+(G.mapMarkers||[]).filter(function(x){return x&&(x.type==='unit'||x.type==='battle');}).length;
 if(s!==sig&&cities.length){sig=s;build();}}catch(e){bad(e);}},700);
window.VESTARA3D={_mk:mkCity,rebuild:function(){sig='';}};
})();
