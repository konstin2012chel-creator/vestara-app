/* VESTARA — 3D-мир на карте: города, машины, поезда, самолёты, армии, а в современности дроны и ракеты.
   Всё появляется при приближении карты. Нужен three.min.js (лежит рядом). Подключается после army.js. */
(function(){'use strict';
var T=window.THREE;if(!T){console.warn('[3D] three.js не загружен');return;}
var TL=.62,COS=Math.cos(TL),SIN=Math.sin(TL),D=3000;
var RT=[],bd_,M=null,cv,rd,sc,cam,raf=0,t0=0,cw=0,ch=0,sig='',ownC={},ownT=-1,cities=[],C={},PL=[],TR=[],WR=[],DR=[],ST=[],FX=[],WP=[],spT=0,rails;
var UB=new T.BoxGeometry(1,1,1),UC=new T.CylinderGeometry(.5,.5,1,10).rotateX(Math.PI/2),US=new T.SphereGeometry(.5,8,6),MT={};
function mat(c,e){var k=c+(e?'e':'');return MT[k]||(MT[k]=e?new T.MeshBasicMaterial({color:c}):new T.MeshStandardMaterial({color:c,roughness:.58,metalness:.14}));}
function bx(g,w,d,h,c,x,y,z,e){var m=new T.Mesh(UB,mat(c,e));m.scale.set(w,d,h);m.position.set(x||0,y||0,(z||0)+h/2);g.add(m);return m;}
function cy(g,r,h,c,x,y,z){var m=new T.Mesh(UC,mat(c));m.scale.set(r*2,r*2,h);m.position.set(x||0,y||0,(z||0)+h/2);g.add(m);return m;}
function sp(g,r,c,x,y,z){var m=new T.Mesh(US,mat(c,1));m.scale.setScalar(r*2);m.position.set(x,y,z);g.add(m);return m;}
var GT={},WM={},GT2={};
function groundMat(Rr,e){
  var key='gnd'+e+'_'+Rr;
  if(GT2[key])return GT2[key];
  var base=e<=3?'#7a8260':'#6f6b52',dark=e<=3?'#6e7757':'#655f46';
  var t=tex(function(x,w,h){
    x.fillStyle=base;x.fillRect(0,0,w,h);
    for(var i=0;i<900;i++){
      x.fillStyle=Math.random()<.55?'rgba(0,0,0,.05)':'rgba(255,255,255,.05)';
      var r=Math.random()*4+1;x.fillRect(Math.random()*w,Math.random()*h,r,r);
    }
    for(var j=0;j<w/14;j++){x.fillStyle=dark;x.fillRect(j*14+Math.random()*6,0,2,h);x.fillRect(0,j*14+Math.random()*6,w,2);}
  },256,256);
  t.wrapS=t.wrapT=T.RepeatWrapping;var rep=Math.max(2,Math.round(Rr/8));t.repeat.set(rep,rep);
  GT2[key]=new T.MeshStandardMaterial({map:t,roughness:.96,metalness:0});
  return GT2[key];
}
function asphaltMat(Rr,e){
  var key='asph'+e+'_'+Rr;
  if(GT2[key])return GT2[key];
  var base=e<=2?'#57544e':'#454a4f';
  var t=tex(function(x,w,h){
    x.fillStyle=base;x.fillRect(0,0,w,h);
    for(var i=0;i<1000;i++){
      var r=Math.random()*2.5+.4;
      x.fillStyle=Math.random()<.5?'rgba(0,0,0,.08)':'rgba(255,255,255,.05)';
      x.fillRect(Math.random()*w,Math.random()*h,r,r);
    }
    x.strokeStyle='rgba(0,0,0,.20)';x.lineWidth=2;
    x.beginPath();x.moveTo(0,h/2);x.lineTo(w,h/2);x.stroke();
    x.fillStyle='rgba(255,255,255,.28)';x.fillRect(w/2-3,0,6,10);
  },256,256);
  t.wrapS=t.wrapT=T.RepeatWrapping;var rep=Math.max(2,Math.round(Rr/6));t.repeat.set(rep,rep);
  GT2[key]=new T.MeshStandardMaterial({map:t,roughness:.9,metalness:.02});
  return GT2[key];
}
function tex(f,w,h){var c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);var t=new T.CanvasTexture(c);t.anisotropy=4;return t;}
function gmat(e){return GT[e]||(GT[e]=new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:tex(function(x,w,h){var m=e===4,g=x.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
 g.addColorStop(0,m?'rgba(52,56,64,.8)':'rgba(70,64,52,.75)');g.addColorStop(.65,m?'rgba(52,56,64,.5)':'rgba(70,64,52,.45)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,w,h);
 x.strokeStyle=m?'rgba(190,195,205,.35)':'rgba(200,185,150,.3)';x.lineWidth=2;for(var i=1;i<10;i++){x.beginPath();x.moveTo(i*w/10,0);x.lineTo(i*w/10,h);x.moveTo(0,i*h/10);x.lineTo(w,i*h/10);x.stroke();}},256,256)}));}
function wmat(e,c,hc){var k=e+'|'+c+'|'+hc;return WM[k]||(WM[k]=new T.MeshStandardMaterial({map:tex(function(x,w,h){x.fillStyle='#'+('000000'+c.toString(16)).slice(-6);x.fillRect(0,0,w,h);var cl=e===4?4:3,rw=hc*2+2,i,j;
 for(i=0;i<cl;i++)for(j=0;j<rw;j++){x.fillStyle=Math.random()<.18?'#ffe9a0':e===4?'#243447':'#3b3a36';x.fillRect(i*w/cl+w/cl*.2,j*h/rw+h/rw*.2,w/cl*.55,h/rw*.5);}},64,128),roughness:.72,metalness:.06}));}
function hs(s){var h=7;s=String(s);for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return h;}
function rg(s){return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function era(){var y=parseInt(String(window.G&&G.date||'').slice(0,4),10);if(!y)y=({'1914':1914,'1936':1936,'1945':1945})[window.G&&G.scenario]||2024;return y<1925?1:y<1940?2:y<1990?3:4;}
function cen(n){try{var c=getCountryCenter(n);return c&&isFinite(c[0])?c:null;}catch(e){return null;}}
function col(n){try{return new T.Color(countryOwnColor(findCanonicalName(n))).getHex();}catch(e){return 0x888888;}}
function wars(){try{return G.strategicSystems.world.wars||[];}catch(e){return[];}}
/* Действительная армия игрока из дерева Генштаба (G.armyx): позиции держания
   значений ll (иначе — центр страны игрока). Отдельная декорация «гарнизон». */
function armyArms(){var out=[];try{
  var w=window.G;if(!w||!w.player||!w.armyx||!Array.isArray(w.armyx.u))return out;
  var ar=w.armyx,p=cen(w.player);if(!p)return out;
  var pc;try{pc=col(w.player);}catch(e){pc=0x3a9bb8;}
  ar.u.forEach(function(u){if(!u||u.l!==4)return;
    var op=null;try{op=(ar.op||[]).find(function(o){if(!o)return false;var ids=o.as&&o.as.length?o.as:[o.a];return ids.indexOf(u.id)>=0;});}catch(e){}
    var ll=null;
    if(op){var tc=cen(op.t);if(tc){var f2=0.25+0.6*Math.max(0,Math.min(1,op.p||0));ll=[p[0]+(tc[0]-p[0])*f2,p[1]+(tc[1]-p[1])*f2];}}
    if(!ll){var h=ar.hold&&ar.hold[u.id]&&ar.hold[u.id].ll;ll=h&&isFinite(h[0])&&isFinite(h[1])?[h[0],h[1]]:[p[0],p[1]];}
    out.push({n:'gar.'+String(u.n||u.id),p:p.slice(),q:ll.slice(),f:ll.slice(),pc:pc,ec:pc,garrison:true,count:0});});
 }catch(e){}return out;}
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
function atlas(){if(!TX){TX=tex(function(x,w,h){
  // Фасад: мягкий вертикальный градиент (лёгкий AO вверху, светлее внизу)
  var gr=x.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#d3cec3');gr.addColorStop(.55,'#e3dfd4');gr.addColorStop(1,'#cfc9bb');x.fillStyle=gr;x.fillRect(0,0,w,h);
  // Боковые кромки (углы здания читаются чётче)
  x.fillStyle='rgba(90,80,66,.18)';x.fillRect(0,0,3,h);x.fillRect(w-3,0,3,h);
  // Окно — тёмное стекло с внутренним свечением
  x.fillStyle='#1e2631';x.fillRect(9,10,46,44);
  var wg=x.createLinearGradient(0,10,0,54);wg.addColorStop(0,'#7f95ae');wg.addColorStop(.45,'#46546a');wg.addColorStop(1,'#202936');x.fillStyle=wg;x.fillRect(11,12,42,40);
  // Светлое «отражение» вверху стекла
  x.fillStyle='rgba(220,230,240,.22)';x.fillRect(12,13,40,6);
  // Балконная узор (разрез окна)
  x.fillStyle='#1e2631';x.fillRect(30,12,4,40);x.fillRect(12,30,40,3);
  // Горящие окна (тёплая лампа)
  x.fillStyle='rgba(255,206,120,.9)';x.fillRect(15,18,9,11);x.fillStyle='rgba(255,188,96,.7)';x.fillRect(38,38,9,10);
  x.fillStyle='rgba(255,236,180,.5)';x.fillRect(15,18,9,3);
  // Резной карниз (тонкая полоса под сценой окна)
  x.fillStyle='rgba(255,255,255,.32)';x.fillRect(0,54,w,2);
  // Оттон утюга — под окном
  x.fillStyle='rgba(0,0,0,.12)';x.fillRect(9,54,46,3);
},64,64);TX.wrapS=TX.wrapT=T.RepeatWrapping;}return TX;}
function cmat(){return CM||(CM=new T.MeshStandardMaterial({map:atlas(),vertexColors:true,side:T.DoubleSide,roughness:.62,metalness:.08}));}
function GB(r){this.p=[];this.c=[];this.u=[];this.r=r;}
GB.prototype={
 k:function(h,j){var c=new T.Color(h),f=1+(this.r()-.5)*(j===undefined?.16:j);return[c.r*f,c.g*f,c.b*f];},
 t:function(a,b,c,k,ua,ub,uc){var v=[a,b,c],uu=[ua||[.1,.1],ub||[.1,.1],uc||[.1,.1]];for(var i=0;i<3;i++){this.p.push(v[i][0],v[i][1],v[i][2]);this.c.push(k[0],k[1],k[2]);this.u.push(uu[i][0],uu[i][1]);}},
 q:function(a,b,c,d,k,u,v){if(u){this.t(a,b,c,k,[0,0],[u,0],[u,v]);this.t(a,c,d,k,[0,0],[u,v],[0,v]);}else{this.t(a,b,c,k);this.t(a,c,d,k);}},
 box:function(x,y,z,w,d,h,a,k,rep){var s=Math.sin(a),co=Math.cos(a),hw=w/2,hd=d/2,i,C=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(function(q){return[x+q[0]*co-q[1]*s,y+q[0]*s+q[1]*co];});
  for(i=0;i<4;i++){var A=C[i],B=C[(i+1)%4],L=Math.hypot(B[0]-A[0],B[1]-A[1]);this.q([A[0],A[1],z],[B[0],B[1],z],[B[0],B[1],z+h],[A[0],A[1],z+h],k,rep?Math.max(1,Math.round(L*rep)):0,Math.max(1,Math.round(h/FL)));}
  var rk=[k[0]*.66,k[1]*.66,k[2]*.66];this.q([C[0][0],C[0][1],z+h],[C[1][0],C[1][1],z+h],[C[2][0],C[2][1],z+h],[C[3][0],C[3][1],z+h],rk);return C;},
 gable:function(x,y,z,w,d,rh,a,kr,kw){var s=Math.sin(a),co=Math.cos(a),hw=w/2,hd=d/2;function P(lx,ly,lz){return[x+lx*co-ly*s,y+lx*s+ly*co,z+lz];}
  this.q(P(-hw,-hd,0),P(hw,-hd,0),P(hw,0,rh),P(-hw,0,rh),kr);this.q(P(hw,hd,0),P(-hw,hd,0),P(-hw,0,rh),P(hw,0,rh),kr);this.t(P(-hw,hd,0),P(-hw,-hd,0),P(-hw,0,rh),kw);this.t(P(hw,-hd,0),P(hw,hd,0),P(hw,0,rh),kw);},
 pyr:function(x,y,z,w,d,h,a,k){var s=Math.sin(a),co=Math.cos(a),hw=w/2,hd=d/2,T0=[x,y,z+h];function P(lx,ly){return[x+lx*co-ly*s,y+lx*s+ly*co,z];}var C=[P(-hw,-hd),P(hw,-hd),P(hw,hd),P(-hw,hd)];for(var i=0;i<4;i++)this.t(C[i],C[(i+1)%4],T0,k);},
 lathe:function(x,y,z,pr,sg,k){for(var i=0;i<pr.length-1;i++){var r0=pr[i][0],z0=pr[i][1],r1=pr[i+1][0],z1=pr[i+1][1];for(var j=0;j<sg;j++){var a0=j/sg*TP,a1=(j+1)/sg*TP,c0=Math.cos(a0),s0=Math.sin(a0),c1=Math.cos(a1),s1=Math.sin(a1);
   this.q([x+r0*c0,y+r0*s0,z+z0],[x+r0*c1,y+r0*s1,z+z0],[x+r1*c1,y+r1*s1,z+z1],[x+r1*c0,y+r1*s0,z+z1],k);}}},
 fr:function(x,y,z,w0,w1,h,k,rep){var a=[[-1,-1],[1,-1],[1,1],[-1,1]],i;for(i=0;i<4;i++){var A=a[i],B=a[(i+1)%4];this.q([x+A[0]*w0/2,y+A[1]*w0/2,z],[x+B[0]*w0/2,y+B[1]*w0/2,z],[x+B[0]*w1/2,y+B[1]*w1/2,z+h],[x+A[0]*w1/2,y+A[1]*w1/2,z+h],k,rep?Math.round(w0*rep):0,Math.max(1,Math.round(h/FL)));}},
 poly:function(pts,z,k){var cx=0,cy=0,n=pts.length,i;pts.forEach(function(p){cx+=p[0]/n;cy+=p[1]/n;});for(i=0;i<n;i++)this.t([cx,cy,z],[pts[i][0],pts[i][1],z],[pts[(i+1)%n][0],pts[(i+1)%n][1],z],k);},
 rib:function(x1,y1,x2,y2,w,z,k){var dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy)||1,nx=-dy/l*w/2,ny=dx/l*w/2;this.q([x1-nx,y1-ny,z],[x2-nx,y2-ny,z],[x2+nx,y2+ny,z],[x1+nx,y1+ny,z],k);},
 disc:function(x,y,rad,z,k,n){var p=[],i;for(i=0;i<(n||12);i++)p.push([x+Math.cos(i/(n||12)*TP)*rad,y+Math.sin(i/(n||12)*TP)*rad]);this.poly(p,z,k);},
 mesh:function(mt){var g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(this.p),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array(this.c),3));g.setAttribute('uv',new T.BufferAttribute(new Float32Array(this.u),2));g.computeVertexNormals();var m=new T.Mesh(g,mt||cmat());m.userData.own=1;m.castShadow=true;m.receiveShadow=false;return m;}};
var MEGA={'Москва':1,'Лондон':1,'Париж':1,'Берлин':1,'Нью-Йорк':1,'Токио':1,'Пекин':1,'Шанхай':1,'Стамбул':1,'Санкт-Петербург':1,'Каир':1,'Мехико':1,'Сан-Паулу':1,'Мумбаи':1,'Дели':1,'Чикаго':1,'Вена':1,'Лос-Анджелес':1,'Буэнос-Айрес':1,'Калькутта':1};
function tier(c){return MEGA[c.n]?3:c.cap?2:(hs(c.n)%3?1:0);}
var PW={1:[0xd8c8a8,0xc9b48c,0xb8a58a,0xcdb59a,0xa89478,0x9a5b45],2:[0xd2c6ae,0xc2b69e,0xb4aa96,0xcdbfa4,0xa39a88,0x95604c],3:[0xb8b4aa,0xa6a095,0xc2b9a5,0x9aa0a0,0xaaa59a],4:[0xc9ced3,0xaab2ba,0xd5cfc4,0xb8b0a3,0xbcc4cc]},
 PR={1:[0xa5532f,0x8f4a30,0x6c5a52,0x7a7a80],2:[0x9a5033,0x7d4a38,0x6c6a6a],3:[0x6e6a66,0x8a8580,0x5c5a58],4:[0x6e6a66,0x8a8580,0x5c5a58]},GL=[0x7f98ab,0x8fb0c8,0x6f8ea8,0x9bb0c0];
function pk(a,r){return a[(r()*a.length)|0];}
GB.prototype.mans=function(x,y,z,w,d,h,a,k,ins){var s=Math.sin(a),co=Math.cos(a),hw=w/2,hd=d/2,iw=hw-ins,id=hd-ins,i,j;function P(lx,ly,lz){return[x+lx*co-ly*s,y+lx*s+ly*co,z+lz];}
 var o=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]],n=[[-iw,-id],[iw,-id],[iw,id],[-iw,id]];for(i=0;i<4;i++){j=(i+1)%4;this.q(P(o[i][0],o[i][1],0),P(o[j][0],o[j][1],0),P(n[j][0],n[j][1],h),P(n[i][0],n[i][1],h),k);}
 this.q(P(n[0][0],n[0][1],h),P(n[1][0],n[1][1],h),P(n[2][0],n[2][1],h),P(n[3][0],n[3][1],h),k);};
var TM;function tmat(){return TM||(TM=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map:(function(){var t=tex(function(x,w,h){x.fillStyle='#e6dcc4';x.fillRect(0,0,w,h);x.fillStyle='#4a3626';x.fillRect(0,0,w,5);x.fillRect(0,h-5,w,5);x.fillRect(0,0,5,h);x.fillRect(w-5,0,5,h);x.fillRect(0,h/2-2,w,4);x.fillRect(w/2-2,0,4,h);x.fillStyle='#5a6a7a';x.fillRect(12,10,16,14);x.fillRect(36,10,16,14);x.fillRect(12,36,16,14);x.fillRect(36,36,16,14);},64,64);t.wrapS=t.wrapT=T.RepeatWrapping;return t;})(),roughness:.58,metalness:.07}));}
/* ================================================================
   DETAIL MODELS — детализированные 3D-модели VESTARA (стиль современных
   игр уровня GTA 5): PBR-материалы, естественные цвета, тени.
   Оси модели: X — длина (вперёд), Y — ширина, Z — высота (z=0 — земля).
 ================================================================ */
var _GEO = {};
function _go(key, make){ return _GEO[key] || (_GEO[key] = make()); }
var _MAT = {};
function _sm(c, r, m){
  var rr = r === undefined ? .55 : r, mm = m === undefined ? .12 : m;
  var k = c + '|' + rr + '|' + mm;
  return _MAT[k] || (_MAT[k] = new T.MeshStandardMaterial({color:c, roughness:rr, metalness:mm}));
}
function _glass(){ return _MAT.glass || (_MAT.glass = new T.MeshStandardMaterial({color:0x1d2936, roughness:.16, metalness:.42})); }
function _tyre(){ return _MAT.tyre || (_MAT.tyre = new T.MeshStandardMaterial({color:0x1e1d1b, roughness:.92, metalness:.03})); }
function _shade(c,f){
  var col = new T.Color(c); col.multiplyScalar(f);
  return col.getHex();
}
function blk(g,c,x,y,z,w,h,d,rx,ry,rz){
  var m = new T.Mesh(UB, _sm(c));
  m.position.set(x||0, y||0, z||0);
  if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
  m.scale.set(w||1, h||1, d||1);
  m.castShadow = true; m.receiveShadow = false;
  g.add(m); return m;
}
function _cb(g,c,x,y,z,w,h,d,rx,ry,rz){ return blk(g,c,x,y,z,w,h,d,rx,ry,rz); }
function cylB(g,c,x,y,z,r,len,axis,cast){
  var m = new T.Mesh(_go('cy'+r+'_'+len, function(){ return new T.CylinderGeometry(r,r,len,14); }), _sm(c));
  m.position.set(x||0, y||0, z||0);
  if (axis === 'x') m.rotation.z = Math.PI/2;
  else if (axis === 'z') m.rotation.x = Math.PI/2;
  m.castShadow = cast !== false;
  g.add(m); return m;
}
function coneB(g,c,x,y,z,r,h,axis,cast,sx,sy,sz){
  var m = new T.Mesh(_go('co'+r+'_'+h, function(){ return new T.ConeGeometry(r,h,16); }), _sm(c));
  m.position.set(x||0, y||0, z||0);
  if (axis === 'x') m.rotation.z = -Math.PI/2;
  else if (axis === 'z') m.rotation.x = Math.PI/2;
  if (sx !== undefined) m.scale.set(sx, sy, sz);
  m.castShadow = cast !== false;
  g.add(m); return m;
}
function sphB(g,c,x,y,z,r,sx,sy,sz,cast){
  var m = new T.Mesh(_go('sp'+r, function(){ return new T.SphereGeometry(r,14,11); }), _sm(c));
  m.position.set(x||0, y||0, z||0);
  if (sx !== undefined) m.scale.set(sx, sy, sz);
  m.castShadow = cast !== false;
  g.add(m); return m;
}
function wheelB(g,r,th,x,y,z,hub){
  var wm = new T.Mesh(_go('wl'+r+'_'+th, function(){ return new T.CylinderGeometry(r,r,th,16); }), _tyre());
  wm.position.set(x||0, y||0, z||0);
  wm.castShadow = true;
  var hm = new T.Mesh(_go('wb'+r, function(){ return new T.CylinderGeometry(r*0.56, r*0.56, th*1.14, 12); }), _sm(hub === undefined ? 0xbfb7a6 : hub, .38, .62));
  hm.castShadow = false;
  wm.add(hm);
  g.add(wm);
  if (g.userData) { if (!g.userData.wh) g.userData.wh = []; g.userData.wh.push(wm); }
  return wm;
}

/* ---------- машины / транспорт ---------- */
function carBase(g, o) {
  var len = o.len || 2.3, w = o.wide || 1.02, c = o.color;
  var cabX = o.cabinX === undefined ? -0.08 : o.cabinX;
  var cabL = o.cabinLen || 1.34, cabH = o.cabinH || 0.50, cabZ = o.cabinZ || 0.92;
  var cabW = o.cabW || w * 0.88, cabBase = o.cabinZ_base || 0.70;
  // низ / днище
  blk(g, _shade(c, .74), 0, 0, 0.26, len, w, 0.50);
  // верх корпуса
  blk(g, c, 0, 0, 0.46, len * 0.94, w * 0.94, 0.18);
  // капот (перед) и багажник (зад)
  blk(g, _shade(c, .88), len * 0.33, 0, 0.60, len * 0.30, w * 0.84, 0.22);
  blk(g, _shade(c, .88), -len * 0.34, 0, 0.58, len * 0.27, w * 0.84, 0.18);
  // бамперы
  blk(g, 0x2e2c2a, len * 0.5 + 0.05, 0, 0.20, 0.14, w * 0.98, 0.16);
  blk(g, 0x2e2c2a, -len * 0.5 - 0.05, 0, 0.20, 0.14, w * 0.98, 0.16);
  // решётка
  blk(g, 0x242326, len * 0.5 + 0.035, 0, 0.40, 0.05, w * 0.58, 0.13);
  // фары и задние фонари
  blk(g, 0xfff3c2, len * 0.5 + 0.02, w * 0.33, 0.42, 0.06, 0.22, 0.12);
  blk(g, 0xfff3c2, len * 0.5 + 0.02, -w * 0.33, 0.42, 0.06, 0.22, 0.12);
  blk(g, 0xd42a2a, -len * 0.5 - 0.02, w * 0.33, 0.42, 0.06, 0.20, 0.12);
  blk(g, 0xd42a2a, -len * 0.5 - 0.02, -w * 0.33, 0.42, 0.06, 0.20, 0.12);
  if (o.open) {
    // открытая кабина: сиденья, приборка, ветровик
    blk(g, 0x3a2c22, cabX - 0.16, 0, cabZ - 0.28, 0.48, cabW * 0.78, 0.34);
    blk(g, 0x2c2621, cabX + 0.34, 0, cabZ - 0.34, 0.24, cabW * 0.86, 0.20);
    blk(g, _glass(), cabX + 0.30, 0, cabZ - 0.02, 0.09, cabW * 0.86, 0.30, 0, 0, -0.14);
  } else {
    blk(g, _glass(), cabX, 0, cabZ, cabL * 0.84, cabW, cabH * 0.88);
    blk(g, c, cabX, 0, cabZ + cabH * 0.70, cabL * 0.86, cabW * 0.9, 0.15);
  }
  if (o.seats) blk(g, 0x3a2c22, cabX - 0.16, 0, cabZ - 0.36, 0.34, cabW * 0.7, 0.24);
  var wr = o.wheelR || 0.31, wt = o.wheelTh || 0.30;
  wheelB(g, wr, wt, len * 0.33, w * 0.56, wr); wheelB(g, wr, wt, len * 0.33, -w * 0.56, wr);
  wheelB(g, wr, wt, -len * 0.33, w * 0.56, wr); wheelB(g, wr, wt, -len * 0.33, -w * 0.56, wr);
}
function truckBase(g, o) {
  var len = o.len || 2.5, w = o.wide || 1.08, c = o.color, cabL = o.cabLen || 0.9;
  // рама
  blk(g, 0x2f2c28, 0, 0, 0.32, len, w * 0.82, 0.26);
  // кабина (перед)
  blk(g, c, (len - cabL) * 0.5, 0, 0.32 + (o.cabH || 0.62) / 2 + 0.13, cabL * 0.92, w * 0.92, o.cabH || 0.62);
  // лобовое
  blk(g, _glass(), (len - cabL) * 0.5 + cabL * 0.22, 0, 0.56 + (o.cabH || 0.62) * 0.46, cabL * 0.5, w * 0.8, (o.cabH || 0.62) * 0.52);
  // фара
  blk(g, 0xfff3c2, len * 0.5 - 0.02, w * 0.32, 0.46, 0.06, 0.20, 0.13);
  blk(g, 0xfff3c2, len * 0.5 - 0.02, -w * 0.32, 0.46, 0.06, 0.20, 0.13);
  // грузовой кузов
  var cargoL = len - cabL - 0.1;
  blk(g, o.cargoColor || _shade(c, .78), -(len - cabL) * 0.5 - 0.02, 0, 0.36 + (o.rearH || 0.72) / 2 + 0.05, cargoL, w * 0.96, o.rearH || 0.72);
  if (o.cargoOpen) blk(g, o.openColor || 0xe4dcc8, -(len - cabL) * 0.5 - 0.02, 0, 0.36 + (o.rearH || 0.72) + 0.02, cargoL * 0.96, w * 0.82, 0.07);
  // бамперы
  blk(g, 0x2e2c2a, len * 0.5 + 0.05, 0, 0.22, 0.13, w * 0.95, 0.16);
  blk(g, 0x2e2c2a, -len * 0.5 - 0.05, 0, 0.22, 0.13, w * 0.95, 0.16);
  var wr = o.wheelR || 0.32; var wt = o.wheelTh || 0.30;
  var wheelX = o.wheelXs || [len * 0.33, -len * 0.33];
  for (var wi = 0; wi < wheelX.length; wi++) {
    wheelB(g, wr, wt, wheelX[wi], w * 0.5 - wt * 0.30, wr);
    wheelB(g, wr, wt, wheelX[wi], -(w * 0.5 - wt * 0.30), wr);
  }
}
function horseCart(g, o) {
  o = o || {};
  var c = o.color || 0x7a5233;
  // деревянный экипаж
  blk(g, 0x6b4a2b, 0, 0, 0.52, 1.9, 1.05, 0.16);
  blk(g, o.body || 0x9a5b45, 0, 0, 0.62 + (o.tall || 0.72) / 2, 1.5, 0.92, o.tall || 0.72);
  blk(g, o.top || 0xe8dcc0, 0.05, 0, 0.62 + (o.tall || 0.72) + 0.03, 1.42, 0.84, 0.10);
  // колесные оси
  cylB(g, 0x2a2a2a, -0.7, 0, 0.42, 0.07, 1.5, 'y');
  wheelB(g, 0.44, 0.12, -0.7, 0.62, 0.44, 0x3a2a1a); wheelB(g, 0.44, 0.12, -0.7, -0.62, 0.44, 0x3a2a1a);
  // проушины и огни
  blk(g, 0x2e2c2a, 0.9, 0, 0.40, 0.10, 0.16, 0.10);
  // лошади (2)
  for (var s = -1; s <= 1; s += 2) {
    var hx = 1.42, hy = s * 0.30, hc = o.horse || (s < 0 ? 0x5a3a26 : 0x3f2d1f);
    sphB(g, hc, hx, hy, 1.02, 0.42, 1.5, 1.0, 1.05); // тело
    cylB(g, hc, hx + 0.42, hy, 1.28, 0.16, 0.78, 'x'); // шея
    sphB(g, hc, hx + 0.82, hy, 1.52, 0.17, 1.35, 0.75, 0.8); // голова
    var legX = [hx - 0.3, hx + 0.3], legY = [hy - 0.12, hy + 0.12];
    for (var qi = 0; qi < 2; qi++) for (var qj = 0; qj < 2; qj++) {
      cylB(g, hc, legX[qi], legY[qj], 0.42, 0.10, 0.78, 'z');
    }
    coneB(g, hc, hx - 0.62, hy, 0.94, 0.14, 0.62, 'x'); // хвост
    cylB(g, 0x2a2a2a, hx + 0.30, hy, 0.60, 0.05, 0.9, 'x'); // хомутный ремень
  }
}

/* --- 16 street-моделей, по эпохам --- */
var STREET_TYPES = {
  1: ['touring1914', 'roadster1914', 'horseCarriage', 'horseCarriage', 'delivery1914', 'bus1914'],
  2: ['sedan1936', 'bus1936', 'lorry1936', 'coupe1936', 'pedicab1936'],
  3: ['jeep1945', 'militaryTruck1945', 'staffCar1945', 'ambulance1945'],
  4: ['sedan2024', 'suv2024', 'bus2024', 'van2024', 'delivery2024', 'ambulance2024']
};
function _streetTypes(era) { return STREET_TYPES[era] || STREET_TYPES[4]; }
function _street(era, type, color) {
  var g = new T.Group();
  g.userData = { era: era, vehicleType: type, wh: [] };
  var c = color || 0x52654b;
  switch (type) {
    case 'horseCarriage':
      horseCart(g, { color: c }); break;
    case 'touring1914':
      carBase(g, { len: 2.45, wide: 1.0, color: c, open: true, cabinX: 0.05, cabinLen: 0.95, cabinH: 0.36, wheelR: 0.32, wheelTh: 0.24 });
      blk(g, 0x3a3a3c, 0.72, 0, 0.60, 0.32, 0.62, 0.34); // радитор
      blk(g, 0xe8d9b8, -0.35, 0, 1.02, 0.8, 0.72, 0.08); // крыша-чехол
      break;
    case 'roadster1914':
      carBase(g, { len: 2.0, wide: 0.96, color: c, open: true, cabinX: -0.05, cabinLen: 0.82, cabinH: 0.32, wheelR: 0.30, wheelTh: 0.24 });
      blk(g, 0xe8d9b8, -0.72, 0, 0.82, 0.42, 0.8, 0.34);
      break;
    case 'delivery1914':
      truckBase(g, { len: 2.7, wide: 1.06, color: c > 0x666666 ? _shade(c, .8) : c, cabLen: 0.85, cabH: 0.58, rearH: 0.66, cargoColor: 0x6a5236, wheelR: 0.32, wheelTh: 0.28 });
      blk(g, 0x3a2a1a, -0.15, 0, 1.06, 0.9, 0.78, 0.06); // брезент
      break;
    case 'bus1914':
      /* открытый автобус 1914: большая открытая кабина для пассажиров */
      carBase(g, { len: 3.2, wide: 1.08, color: c, open: true, cabinX: -0.15, cabinLen: 2.2, cabinH: 0.36, cabinZ: 0.62, cabinZ_base: 0.62, wheelR: 0.38, wheelTh: 0.26 });
      blk(g, 0x6b4a2b, 1.15, 0, 0.92, 0.16, 0.88, 0.34); // столбы
      blk(g, 0x6b4a2b, -0.45, 0, 0.92, 0.16, 0.88, 0.34); // столбы
      blk(g, 0xe8dcc0, 0.02, 0, 1.28, 2.5, 0.94, 0.08); // крыша-чехол
      blk(g, 0xffffff, 0.02, 0, 0.70, 2.9, 0.10, 0.05); // порог
      for (var b1 = 0; b1 < 3; b1++) blk(g, 0x6b4a2b, 1.05 - b1 * 0.95, 0, 1.02, 0.12, 0.84, 0.28); // скамейки
      blk(g, 0x3a322c, 1.35, 0, 0.55, 0.34, 0.72, 0.32); // моторный отсек
      cylB(g, 0x2a2a2a, 1.62, 0, 0.44, 0.07, 0.95, 'y'); // проушины колёсной оси
      break;
    case 'pedicab1936':
      /* рикша 1936: боковой велосипедный экипаж с велосипедистом */
      blk(g, 0x2f2c28, 0, 0, 0.18, 2.3, 1.02, 0.30); // рама
      blk(g, c, 0.58, 0, 0.58, 1.65, 1.02, 0.44); // боковое сидение
      blk(g, 0x3a322c, 0.62, 0, 0.92, 0.85, 0.94, 0.18, 0, 0, 0); // сиденье крышка
      sphB(g, 0xe8c39e, -0.98, 0, 1.24, 0.20, 1.0, 1.15, 1.0); // голова велосипедиста
      cylB(g, 0x2a2a2a, -0.98, 0, 0.78, 0.11, 0.50, 'z'); // шея
      blk(g, 0x3a322c, -0.98, 0, 0.98, 0.30, 0.24, 0.42); // торс
      blk(g, 0x3a322c, -0.98, 0.20, 0.95, 0.12, 0.12, 0.38, 0, 0, .5); // рука лево
      blk(g, 0x3a322c, -0.98, -0.20, 0.95, 0.12, 0.12, 0.38, 0, 0, -.5); // рука право
      coneB(g, 0x2a2020, -0.98, 0, 1.54, 0.20, 0.30, 'z'); // шляпа
      sphB(g, 0x5a4632, 0.30, 0.30, 0.80, 0.12); // колокол
      wheelB(g, 0.32, 0.18, 1.02, 0.44, 0.32); wheelB(g, 0.32, 0.18, 1.02, -0.44, 0.32); // колёса сидения
      wheelB(g, 0.26, 0.16, -0.70, 0, 0.26); // ведущее колесо велосипедиста
      cylB(g, 0x2a2a2a, -0.70, 0, 0.55, 0.07, 0.62, 'z'); // подседельник
      break;
    case 'sedan1936':
      carBase(g, { len: 2.5, wide: 1.04, color: c, cabinX: -0.05, cabinLen: 1.42, cabinH: 0.48, cabinZ: 0.95, wheelR: 0.33, wheelTh: 0.26 });
      blk(g, 0xc8c0a8, 0.02, 0, 1.20, 1.05, 0.86, 0.10); // сплюснутая крыша
      break;
    case 'coupe1936':
      carBase(g, { len: 2.15, wide: 0.98, color: c, cabinX: -0.10, cabinLen: 1.05, cabinH: 0.46, cabinZ: 0.92, wheelR: 0.31, wheelTh: 0.25 });
      blk(g, 0xc8c0a8, -0.10, 0, 1.24, 0.78, 0.78, 0.09); // панель крыши
      break;
    case 'bus1936':
      truckBase(g, { len: 2.9, wide: 1.12, color: c, cabLen: 0.62, cabH: 0.72, rearH: 0.92, rearColor: _shade(c, .92), wheelR: 0.34, wheelTh: 0.26, wheelXs: [1.08, -0.95] });
      for (var k = 0; k < 5; k++) blk(g, 0x223140, 0.95 - k * 0.62, 0, 0.88, 0.44, 1.02, 0.30);
      break;
    case 'lorry1936':
      truckBase(g, { len: 2.6, wide: 1.06, color: c, cabLen: 0.72, cabH: 0.66, rearH: 0.86, cargoColor: 0x6b5a48, wheelR: 0.33, wheelTh: 0.28, wheelXs: [1.0, -0.85, -1.12] });
      blk(g, 0x3a2a1a, -0.28, 0, 1.10, 0.62, 0.70, 0.30); // пантограф
      break;
    case 'jeep1945':
      carBase(g, { len: 2.05, wide: 1.02, color: c, open: true, cabinX: -0.05, cabinLen: 1.0, cabinH: 0.40, wheelR: 0.38, wheelTh: 0.30 });
      blk(g, 0xd8d0b8, -0.30, 0, 0.98, 0.78, 0.86, 0.09); // брезент крыши
      blk(g, 0x2a2a2a, 1.02, 0, 0.50, 0.09, 0.95, 0.22); // радиатор
      break;
    case 'militaryTruck1945':
      truckBase(g, { len: 2.75, wide: 1.14, color: c, cabLen: 0.78, cabH: 0.70, rearH: 0.86, rearColor: 0x5a5a3c, wheelR: 0.36, wheelTh: 0.32, wheelXs: [1.12, -0.78, -1.08] });
      blk(g, 0x4a4a38, -0.48, 0, 1.16, 1.10, 0.78, 0.48); // камуфлированная крыша
      break;
    case 'ambulance1945':
      /* полевая санитарная машина 1945: белый кузов, красный крест, капот */
      truckBase(g, { len: 2.9, wide: 1.10, color: c, cabLen: 0.80, cabH: 0.62, rearH: 0.84, rearColor: 0xe4e0d4, wheelR: 0.34, wheelTh: 0.30, wheelXs: [1.12, -0.78] });
      blk(g, 0xc23b2e, 0.55, 0, 1.44, 0.10, 0.66, 0.06); // крест горизонталь
      blk(g, 0xc23b2e, 0.55, 0, 1.44, 0.36, 0.10, 0.06); // крест вертикаль
      blk(g, 0xd4d0c8, -1.15, 0, 1.14, 0.38, 0.92, 0.05); // лампочка
      cylB(g, 0x2e2c2a, 1.42, 0, 0.55, 0.06, 0.92, 'y'); // бампер
      break;
    case 'staffCar1945':
      carBase(g, { len: 2.6, wide: 1.06, color: c, cabinX: -0.02, cabinLen: 1.56, cabinH: 0.52, cabinZ: 0.96, wheelR: 0.32, wheelTh: 0.26 });
      blk(g, 0xc8c0a8, -0.02, 0, 1.36, 1.20, 0.78, 0.09); // панель крыши
      break;
    case 'sedan2024':
      carBase(g, { len: 2.35, wide: 1.02, color: c, cabinX: -0.05, cabinLen: 1.36, cabinH: 0.46, cabinZ: 0.90, wheelR: 0.34, wheelTh: 0.30, cabW: 0.96 });
      blk(g, 0xc8c0a8, -0.08, 0, 1.34, 1.06, 0.66, 0.07); // рейлинги крыши
      blk(g, 0x2e2c2a, -1.16, 0, 0.50, 0.07, 0.82, 0.30); // спойлер
      break;
    case 'suv2024':
      carBase(g, { len: 2.35, wide: 1.12, color: c, cabinX: -0.08, cabinLen: 1.46, cabinH: 0.62, cabinZ: 0.88, wheelR: 0.40, wheelTh: 0.36 });
      blk(g, 0x3c3a36, -0.08, 0, 1.48, 1.04, 0.84, 0.10); // багажник на крыше
      blk(g, 0x2e2c2a, -1.16, 0, 0.50, 0.07, 1.00, 0.32);
      break;
    case 'bus2024':
      truckBase(g, { len: 2.95, wide: 1.14, color: c, cabLen: 0.55, cabH: 0.80, rearH: 0.98, rearColor: _shade(c, .94), wheelR: 0.36, wheelTh: 0.30, wheelXs: [1.12, -1.0] });
      for (var k2 = 0; k2 < 6; k2++) blk(g, 0x223140, 0.85 - k2 * 0.56, 0, 0.94, 0.42, 1.02, 0.36);
      break;
    case 'van2024':
      truckBase(g, { len: 2.5, wide: 1.12, color: c, cabLen: 0.62, cabH: 0.74, rearH: 0.92, rearColor: _shade(c, .90), wheelR: 0.34, wheelTh: 0.30, wheelXs: [1.02, -0.98] });
      blk(g, _glass(), 0.55, 0, 0.98, 0.38, 0.90, 0.58); // лобовое
      break;
    case 'ambulance2024':
      /* современный реанимационный автомобиль 2024 */
      truckBase(g, { len: 3.15, wide: 1.16, color: 0xe4e4e0, cabLen: 0.82, cabH: 0.78, rearH: 1.02, rearColor: 0xf0f0ec, wheelR: 0.36, wheelTh: 0.32, wheelXs: [1.24, -0.92] });
      blk(g, 0x1c56c4, -0.35, 0, 1.52, 0.80, 0.22, 0.12); // световая балка
      blk(g, 0xd42a2a, 0.58, 0, 1.42, 0.14, 0.48, 0.08); // крест горизонталь
      blk(g, 0xd42a2a, 0.58, 0, 1.42, 0.44, 0.14, 0.08); // крест вертикаль
      blk(g, 0x1c56c4, -0.35, 0.60, 0.92, 1.90, 0.10, 0.34); // боковая полоса
      blk(g, 0x1c56c4, -0.35, -0.60, 0.92, 1.90, 0.10, 0.34); // боковая полоса
      sphB(g, 0x1c56c4, 1.56, 0, 0.44, 0.10); // фара
      blk(g, 0x2e2c2a, -1.52, 0, 1.35, 0.10, 0.72, 0.24); // бампер
      break;
    case 'delivery2024':
      truckBase(g, { len: 2.6, wide: 1.10, color: c, cabLen: 0.66, cabH: 0.68, rearH: 0.92, rearColor: 0xe4dcc8, wheelR: 0.36, wheelTh: 0.32, wheelXs: [1.06, -0.92] });
      blk(g, 0x3a2a1a, 0.1, 0, 1.24, 0.62, 0.78, 0.32);   // груз
      break;
    default:
      carBase(g, { len: 2.2, wide: 1.0, color: c });
  }
  return g;
}

/* --- поезда --- */
function trainModel(era, color, variant) {
  var g = new T.Group();
  g.userData = { era: era, kind: era < 4 ? 'steam-train' : 'modern-electric-train', wh: [] };
  if (variant === 'streamliner') g.userData.kind = '1930s-diesel-streamliner';
  var c = color || 0x536b83;
  if (variant === 'streamliner') {
    // 1930s дизельный поток
    for (var k = 0; k < 4; k++) {
      var carW = 5.6, gap = 6.0, cx = -k * gap;
      blk(g, _shade(c, .9), cx, 0, 0.86, carW - 0.3, 2.0, 0.95, 0, 0, 0); // тело
      sphB(g, _shade(c, .98), cx + carW * 0.46, 0, 0.86, 0.92, 0.62, 1.0, 1.0); // нос
      blk(g, _shade(c, .75), cx, 0, 0.30, carW - 0.6, 1.5, 0.30); // низ
      for (var w = 0; w < 6; w++) blk(g, 0x223140, cx - 1.6 + w * 0.65, 0, 1.06, 0.42, 1.85, 0.30); // окна
      blk(g, 0xd8d0b8, cx, 0, 1.30, carW * 0.5, 0.86, 0.07); // крыша
      blk(g, _shade(c, .80), cx + 1.95, 0, 0.72, 0.95, 1.68, 0.72); // дверь
      blk(g, 0xd4d0c8, cx - 2.10, 0, 0.92, 0.30, 1.30, 0.22); // задняя панель
      blk(g, 0x1c1c1c, cx, 0, 1.34, 0.42, 0.30, 0.34); // багажное отделение
      blk(g, 0x1c1a17, cx + 2.52, 0, 0.62, 0.22, 0.24, 0.10); // стоп-сигнал лево
      blk(g, 0x1c1a17, cx + 2.52, 0, 0.78, 0.22, 0.24, 0.10); // стоп-сигнал право
      wheelB(g, 0.30, 0.24, cx + 1.6, 0.85, 0.30, 0x3a3a3a); wheelB(g, 0.30, 0.24, cx + 1.6, -0.85, 0.30, 0x3a3a3a);
      wheelB(g, 0.30, 0.24, cx - 1.6, 0.85, 0.30, 0x3a3a3a); wheelB(g, 0.30, 0.24, cx - 1.6, -0.85, 0.30, 0x3a3a3a);
    }
    sphB(g, 0x3a3a3a, 1.6, 0, 0.30, 0.30, 1.8, 1.0, 1.1); // редуктор
    return g;
  }
  if (era < 4) {
    /* паровоз */
    var lc = _shade(c, .62);
    var loco = new T.Group(); loco.userData = { kind: 'steam-locomotive', era: era };
    blk(loco, _shade(lc, .82), 0, 0, 0.55, 4.6, 1.85, 1.05);        // корпус локомотива
    blk(loco, lc, 1.35, 0, 1.05, 2.1, 1.45, 0.95);                    // топливный котёл
    cylB(loco, 0x1c1a18, 2.55, 0, 1.85, 0.42, 0.85, 'z');             // дымовая труба
    blk(loco, 0x26221f, -1.85, 0, 1.60, 1.9, 1.75, 1.05);             // кабина
    blk(loco, 0x3a322c, -1.85, 0, 2.12, 1.95, 1.8, 0.16);             // крыша кабины
    blk(loco, 0x1e1a17, 0.45, 0, 1.12, 0.28, 1.5, 1.05);              // облицовка котла
    cylB(loco, 0x2e2a26, 2.65, 0, 1.30, 0.20, 0.42, 'x');             // кожух
    for (var i = 0; i < 6; i++) {                                     // колёса локомотива
      wheelB(loco, 0.40, 0.20, -0.1 + i * 0.78, 1.06, 0.40, 0x3a3a3a); wheelB(loco, 0.40, 0.20, -0.1 + i * 0.78, -1.06, 0.40, 0x3a3a3a);
    }
    g.add(loco);
    g.userData.wh = g.userData.wh.concat(loco.userData.wh || []);
    /* тендер */
    blk(g, 0x332e29, -4.9, 0, 0.72, 2.3, 1.75, 1.25);                 // тело тендера
    blk(g, 0x1c1a17, -4.9, 0, 1.60, 2.1, 1.55, 0.18);                 // крыша тендера
    for (var q2 = 0; q2 < 4; q2++) {
      wheelB(g, 0.40, 0.20, -4.95 + (q2 < 2 ? 1.0 : -1.0), 0.98, 0.40, 0x2a2622); wheelB(g, 0.40, 0.20, -4.95 + (q2 < 2 ? 1.0 : -1.0), -0.98, 0.40, 0x2a2622);
    }
    /* вагоны */
    var coachKind = era === 3 ? 'historical-freight-wagon' : 'historical-passenger-coach';
    var wagonColor = era === 3 ? 0x5a4632 : _shade(c, .9);
    for (var v = 0; v < 4; v++) {
      var cx2 = -8.35 - v * 5.7;
      var grp = new T.Group(); grp.userData = { kind: coachKind, era: era };
      grp.position.set(cx2, 0, 0); g.add(grp);
      blk(grp, wagonColor, 0, 0, 1.02, 4.9, 1.95, 1.35);
      if (era === 3) {
        blk(grp, 0x2c2824, 0, 0, 1.72, 4.7, 1.7, 0.10); // крыша тентов
        blk(grp, 0x2a2622, 0, 0, 1.02, 3.2, 1.99, 0.55); // боковины
      } else {
        blk(grp, 0xc8bfb0, 0, 0, 1.80, 4.9, 1.65, 0.22); // крыша
        for (var w2 = 0; w2 < 5; w2++) blk(grp, 0x223140, -1.65 + w2 * 0.82, 0, 1.28, 0.52, 1.90, 0.36); // окна
      }
      for (var s2 = 0; s2 < 4; s2++) {
        wheelB(grp, 0.38, 0.22, (s2 < 2 ? 1.45 : -1.45), 0.98, 0.38, 0x2a2622); wheelB(grp, 0.38, 0.22, (s2 < 2 ? 1.45 : -1.45), -0.98, 0.38, 0x2a2622);
      }
      g.userData.wh = g.userData.wh.concat(grp.userData.wh || []);
    }
    return g;
  }
  // 2024: современный электрический состав
  for (var i2 = 0; i2 < 5; i2++) {
    var gap2 = 9.4, cx3 = -i2 * gap2;
    var grp2 = new T.Group(); grp2.userData = { kind: 'modern-electric-railcar', era: 4 };
    grp2.position.set(cx3, 0, 0); g.add(grp2);
    blk(grp2, 0xe8e6e2, 0, 0, 1.10, 7.6, 2.15, 1.45); // тело вагона
    blk(grp2, c, 0, 0, 1.80, 7.7, 1.85, 0.12); // крыша с панорамой
    blk(grp2, 0x223140, 3.55, 0, 1.38, 0.20, 1.55, 0.50); // лобовое стекло
    for (var w3 = 0; w3 < 7; w3++) blk(grp2, 0x223140, -2.1 + w3 * 1.0, 0, 1.44, 0.64, 1.78, 0.42); // окна
    blk(grp2, 0x2e2c2a, 2.4, 0, 0.45, 3.6, 1.85, 0.22); // низ
    // нижние лючки
    for (var w4 = 0; w4 < 2; w4++) blk(grp2, 0x4e4c48, -1.6 + w4 * 2.2, 0, 0.44, 1.9, 1.5, 0.16);
    // колёса
    for (var q3 = -1; q3 <= 1; q3 += 2) {
      wheelB(grp2, 0.42, 0.30, 2.15 * q3, 1.05, 0.42, 0x1c1c1c); wheelB(grp2, 0.42, 0.30, 2.15 * q3, -1.05, 0.42, 0x1c1c1c);
      wheelB(grp2, 0.42, 0.30, -2.15 * q3, 1.05, 0.42, 0x1c1c1c); wheelB(grp2, 0.42, 0.30, -2.15 * q3, -1.05, 0.42, 0x1c1c1c);
    }
    if (i2 === 0 || i2 === 2) {
      // токосъёмное оборудование (на крыше, выше z>3.2)
      cylB(grp2, 0xd8d4cc, 0.0, 0, 3.45, 0.16, 1.5, 'x');
      blk(grp2, 0x2e2c2a, 0.0, 0, 3.20, 1.9, 0.34, 0.14);
    }
    g.userData.wh = g.userData.wh.concat(grp2.userData.wh || []);
  }
  return g;
}

/* --- самолёты --- */
function planeModel(era, kind, c) {
  var g = new T.Group();
  g.userData = { era: era, kind: 'plane', pr: null };
  if (era === 1) {
    // биплан 1914
    cylB(g, c, 0, 0, 0.75, 0.50, 6.6, 'x');
    coneB(g, _shade(c, .82), 3.55, 0, 0.75, 0.50, 0.95, 'x');
    sphB(g, 0x1d2936, 1.35, 0, 1.30, 0.32, 1.1, 0.85, 1.0);
    // крылышки (верх/низ)
    blk(g, _shade(c, 1.06), 0.45, 0, 1.55, 1.85, 10.0, 0.22);
    blk(g, _shade(c, 1.06), 0.45, 0, 0.02, 1.85, 10.0, 0.22);
    cylB(g, 0x1c1a17, 2.15, 0, 0.62, 0.10, 0.42, 'x'); // выхлоп
    cylB(g, 0x1c1a17, 2.15, 0.08, 0.70, 0.10, 0.42, 'x'); // выхлоп
    // стойки
    for (var s = -1; s <= 1; s += 2) {
      blk(g, 0x2a2422, 0.45, s * 4.55, 0.90, 0.12, 0.12, 1.30);
      blk(g, 0x2a2422, 0.45, s * 3.40, 0.90, 0.12, 0.12, 1.30);
    }
    blk(g, _shade(c, .78), -3.05, 0, 1.12, 1.3, 0.22, 0.22); // стабилизатор
    blk(g, _shade(c, .78), -3.15, 0, 0.72 + 0.15, 0.22, 0.14, 0.85); // киль
    cylB(g, 0x2a2422, 2.9, 0, 0.75, 0.30, 0.95, 'x'); // мотор
    coneB(g, 0x2a2422, 3.30, 0, 0.75, 0.34, 0.22, 'x'); // капот винта
    var pr = new T.Mesh(_go('pr', function(){ return new T.BoxGeometry(0.12, 2.4, 0.36); }), _sm(0x2a2422));
    pr.position.set(3.45, 0, 0.75); g.add(pr); g.userData.pr = pr;
    return g;
  }
  if (era < 4) {
    var big = kind === 'b';
    var sp = big ? 15.5 : 10.8;
    cylB(g, c, 0, 0, 0.70, 0.50, 8.1, 'x');
    coneB(g, _shade(c, .82), 4.35, 0, 0.70, 0.50, 0.95, 'x');
    sphB(g, 0x1d2936, 2.15, 0, 1.28, 0.40, 1.5, 0.75, 0.9); // кабина
    blk(g, _shade(c, 1.05), 0.62, 0, 0.42, 2.6, sp, 0.28); // крылья
    blk(g, _shade(c, 1.05), -3.35, 0, 0.78, 1.55, 4.6, 0.24); // стабилизатор
    blk(g, _shade(c, .80), -3.50, 0, 1.15, 1.05, 0.36, 0.40); // киль
    if (big) {
      cylB(g, 0x333333, 0.35, 3.9, 0.45, 0.45, 1.6, 'x');
      cylB(g, 0x333333, 0.35, -3.9, 0.45, 0.45, 1.6, 'x');
      cylB(g, 0x3a3a3a, 3.35, 0, 0.70, 0.55, 0.95, 'x');
      var pr2 = new T.Mesh(_go('pr2', function(){ return new T.BoxGeometry(0.12, 2.55, 0.36); }), _sm(0x2a2422));
      pr2.position.set(3.80, 0, 0.70); g.add(pr2); g.userData.pr = pr2;
    } else {
      cylB(g, 0x2a2422, 3.55, 0, 0.70, 0.44, 0.85, 'x');
      var pr3 = new T.Mesh(_go('pr3', function(){ return new T.BoxGeometry(0.12, 2.55, 0.36); }), _sm(0x2a2422));
      pr3.position.set(4.00, 0, 0.70); g.add(pr3); g.userData.pr = pr3;
      cylB(g, 0x1c1a17, 1.35, 0.85, 0.30, 0.16, 0.55, 'x'); // выхлоп лево
      cylB(g, 0x1c1a17, 1.35, -0.85, 0.30, 0.16, 0.55, 'x'); // выхлоп право
      cylB(g, 0x333333, 0.3, 0.85, 0.35, 0.13, 0.65, 'z'); // стойка шасси лево
      cylB(g, 0x333333, 0.3, -0.85, 0.35, 0.13, 0.65, 'z'); // стойка шасси право
      cylB(g, 0x1c1a17, 0.3, 0.85, 0.10, 0.26, 0.30, 'x'); // колесо лево
      cylB(g, 0x1c1a17, 0.3, -0.85, 0.10, 0.26, 0.30, 'x'); // колесо право
    }
    return g;
  }
  // 2024: современный реактивный
  var cc = c, L = 8.6, r = 0.62;
  cylB(g, cc, 0, 0, 0.70, r, L, 'x');
  coneB(g, _shade(cc, 1.06), L * 0.5 + 0.35, 0, 0.70, r * 1.05, 0.95, 'x');
  sphB(g, 0x1d2936, 2.05, 0, 1.22, 0.42, 1.35, 0.78, 0.88); // кокпит
  blk(g, _shade(cc, 1.05), -0.55, 0, 0.30, 2.9, 6.9, 0.26); // крылья (две симметрично)
  for (var s2 = -1; s2 <= 1; s2 += 2) {
    var wg = blk(g, _shade(cc, 1.02), -0.55, s2 * 3.40, 0.42, 2.7, 3.75, 0.20, 0, 0, s2 * 0.62);
    blk(g, _shade(cc, .72), -0.55, s2 * 5.10, 0.55, 2.6, 0.55, 0.16, 0, 0, s2 * 0.45); // концы крыльев
    cylB(g, 0x3a3a3a, -0.40, s2 * 1.95, 0.34, 0.34, 1.7, 'x'); // двигатель
  }
  blk(g, _shade(cc, 1.03), -3.6, 0, 1.15, 1.45, 0.30, 1.15); // киль
  blk(g, _shade(cc, 1.03), -3.8, 0, 1.95, 1.4, 0.20, 0.34); // килевой киль
  blk(g, _shade(cc, 1.0), -3.75, 0, 0.52, 1.5, 3.4, 0.20); // стабилизатор
  cylB(g, 0x2a2a2a, -3.95, 0, 0.70, 0.40, 0.75, 'x'); // сопло
  return g;
}

/* --- войска --- */
function unitModel(k, color, era) {
  var g = new T.Group();
  g.userData = { kind: k, era: era };
  var c = color || 0x53789a;
  var d = era === 4 ? 0x34404a : _shade(c, .72);
  if (k === 'tank' && era === 1) k = 'armoured-car';
  g.userData.kind = k;
  if (k === 'armoured-car') {
    var hc2 = era === 1 ? 0x3f3a33 : 0x37413a;
    blk(g, hc2, 0, 0, 0.42, 4.0, 1.95, 0.55);           // корпус бронемашины
    blk(g, _shade(c, .52), -1.85, 0, 0.85, 0.95, 1.6, 0.35); // капот
    blk(g, _shade(c, .62), -1.30, 0, 0.95, 0.70, 1.50, 0.40); // кабина
    blk(g, _glass(), -1.18, 0, 1.02, 0.45, 1.42, 0.38); // лобовое стекло
    blk(g, 0x2e2c2a, -0.62, 0, 1.16, 0.62, 1.18, 0.10); // панель приборов
    blk(g, 0xd4d0c8, -0.78, 0, 0.72, 0.36, 1.05, 0.22); // сиденья
    blk(g, 0xd4d0c8, -0.78, 0.34, 0.72, 0.34, 0.30, 0.22); // сидение право
    blk(g, 0x2a2a2a, 1.95, 0, 0.32, 0.16, 1.85, 0.28);   // бампер
    // колёса 4
    wheelB(g, 0.46, 0.24, 1.25, 0.92, 0.46); wheelB(g, 0.46, 0.24, 1.25, -0.92, 0.46);
    wheelB(g, 0.46, 0.24, -1.35, 0.92, 0.46); wheelB(g, 0.46, 0.24, -1.35, -0.92, 0.46);
    // башня-полукупол и ствол
    blk(g, 0xd4d0c8, -1.85, 0, 1.32, 0.55, 0.55, 0.35); // башня
    cylB(g, 0x2a2a2a, -0.35, 0, 1.35, 0.13, 2.05, 'x'); // ствол
    cylB(g, 0x3c3c3c, -0.28, 0, 1.10, 0.18, 0.28, 'x'); // кожух
    cylB(g, 0x2a2a2a, -1.90, 0, 1.50, 0.045, 1.9, 'z'); // антенна
    // детали
    blk(g, _shade(c, .38), 0.1, 0, 0.30, 2.3, 1.70, 0.30);  // днище-плита
    blk(g, _shade(c, .38), 1.90, 0, 0.62, 0.11, 1.7, 0.22); // решётка передай до переднего бампера
    for (var s2 = -1; s2 <= 1; s2 += 2) {
      blk(g, 0x3a3228, 0, s2 * 1.05, 0.40, 1.2, 0.10, 0.24); // ступенька (порог)
      blk(g, _shade(c, .50), 1.95, s2 * 0.85, 0.85, 0.09, 0.16, 0.22); // фары
    }
    cylB(g, 0x2a2a2a, 1.95, 0.92, 0.55, 0.11, 0.30, 'x'); // люк-фонарь
    cylB(g, 0x333333, -1.35, 0.95, 0.80, 0.09, 0.42, 'x'); // сигнальная трубка
    // запасное колесо на задней полке
    var _spare = new T.Mesh(_go('sp2', function(){ return new T.CylinderGeometry(0.38, 0.38, 0.16, 14); }), _tyre());
    _spare.position.set(-2.06, 0, 1.05); _spare.rotation.z = Math.PI / 2; g.add(_spare);
    blk(g, 0x1c1c1c, -2.05, 0, 1.05, 0.24, 0.22, 0.40); // корпус запаски
    cylB(g, 0x2a2a2a, 1.95, -0.55, 0.52, 0.08, 0.30, 'x'); // фонарь
    cylB(g, 0x2a2a2a, 1.95, 0.55, 0.52, 0.08, 0.30, 'x'); // фонарь
    blk(g, 0x2e2a24, -2.02, 0, 0.55, 0.16, 0.34, 0.24); // якорка
    cylB(g, 0x1c1a17, -2.02, 0.34, 0.70, 0.06, 0.22, 'x'); // слив
    blk(g, 0x23201c, 0.30, 0, 0.26, 0.24, 0.90, 0.10); // падя
    cylB(g, 0x2a2a2a, -1.42, 0.95, 1.10, 0.05, 0.30, 'z'); // поршень
  } else if (k === 'inf') {
    // ноги
    blk(g, d, -0.16, 0, 0.42, 0.34, 0.18, 0.70);
    blk(g, d, 0.16, 0, 0.42, 0.34, 0.18, 0.70);
    blk(g, _shade(c, .66), -0.16, 0, 0.06, 0.34, 0.22, 0.20); // ботинок
    blk(g, _shade(c, .66), 0.16, 0, 0.06, 0.34, 0.22, 0.20);
    // туловище
    blk(g, c, 0, 0, 1.08, 0.50, 0.46, 0.56);
    blk(g, 0x3a322c, 0, 0, 0.82, 0.52, 0.48, 0.10); // ремень
    blk(g, 0x2a2a2a, 0, 0, 1.30, 0.30, 0.20, 0.10); // пряжка
    blk(g, _shade(c, 1.06), 0, 0, 1.02, 0.46, 0.42, 0.30); // куртка
    // ранец и ремни
    blk(g, _shade(c, .82), -0.05, -0.30, 1.12, 0.46, 0.14, 0.54); // ранец
    blk(g, _shade(c, 1.10), -0.08, 0.24, 1.30, 0.34, 0.14, 0.50); // выступающий ремень
    // голова
    sphB(g, 0xe8c39e, 0, 0, 1.58, 0.24);
    if (era === 1 || era === 2) {
      coneB(g, 0x2a2a2a, 0, 0, 1.83, 0.24, 0.44, 'z'); // шляпа/каска
      cylB(g, 0x2a2a2a, 0, 0, 1.74, 0.28, 0.07, 'z'); // поля
    } else {
      sphB(g, d, 0, 0, 1.86, 0.27, 1.0, 0.65, 1.0); // каска
      blk(g, d, 0, 0, 1.72, 0.34, 0.30, 0.10); // бронеатрибуты
    }
    // руки
    sphB(g, 0xe8c39e, -0.55, 0, 1.30, 0.15);
    sphB(g, 0xe8c39e, 0.55, 0, 1.30, 0.15);
    blk(g, c, -0.42, 0, 1.28, 0.20, 0.30, 0.40); // плечо
    blk(g, c, 0.42, 0, 1.28, 0.20, 0.30, 0.40); // плечо
    // оружие
    blk(g, 0x2a2422, 0.62, 0.06, 1.34, 0.78, 0.13, 0.18, 0, 0, 0.42); // винтовка
    blk(g, 0x2a2422, -0.18, 0.06, 1.30, 0.42, 0.11, 0.18, 0, 0, 0.52); // прицел/приклад
    blk(g, 0x2a2422, 0.10, 0.24, 1.34, 0.28, 0.15, 0.40, 0, 0, 0.52); // рука-локоть
    // коленные накладки
    blk(g, _shade(c, .9), -0.16, 0, 0.30, 0.26, 0.20, 0.26);
    blk(g, _shade(c, .9), 0.16, 0, 0.30, 0.26, 0.20, 0.26);
    // поясной изгиб
    blk(g, 0x2a2422, -0.32, 0, 0.94, 0.18, 0.20, 0.22);
    blk(g, _shade(c, 1.06), 0, 0.26, 1.02, 0.40, 0.10, 0.30); // наплечный ремень
    cylB(g, 0x2e3a2a, 0.62, -0.24, 1.26, 0.14, 0.30, 'x'); // фляга
    blk(g, 0xd4d0c8, 0.30, 0, 1.82, 0.20, 0.10, 0.16); // повязка на голове
  } else if (k === 'cav') {
    var hc = era === 1 ? 0x5a3a26 : era === 2 ? 0x3f2d1f : era === 3 ? 0x3a2a1a : 0x2a2020;
    // лошадь — тело и шея
    sphB(g, hc, 0, 0, 1.20, 0.44, 1.55, 0.95, 1.0);
    cylB(g, hc, 0.55, 0, 1.46, 0.20, 0.78, 'x');
    sphB(g, hc, 1.02, 0, 1.55, 0.21, 1.45, 0.75, 0.85);
    cylB(g, hc, 0.66, 0.09, 1.92, 0.14, 0.42, 'z'); // ухо
    cylB(g, hc, 0.66, -0.09, 1.92, 0.14, 0.42, 'z'); // ухо
    cylB(g, 0x201408, 0.50, 0, 1.66, 0.11, 0.95, 'x'); // грива
    coneB(g, 0x201408, -0.95, 0, 1.12, 0.14, 0.84, 'x'); // хвост
    sphB(g, 0x201408, -1.35, 0, 0.93, 0.14); // кончик хвоста
    var legs = [[0.38, 0.24], [0.38, -0.24], [-0.38, 0.24], [-0.38, -0.24]];
    legs.forEach(function(p){
      cylB(g, hc, p[0], p[1], 0.42, 0.11, 0.72, 'z');
      sphB(g, 0x241a10, p[0], p[1], 0.03, 0.09);
    });
    // повод/удила
    cylB(g, 0x3a2a1a, 1.12, 0, 1.42, 0.035, 0.75, 'x');
    sphB(g, 0x241a10, 0.90, 0, 1.62, 0.05);
    // седло
    blk(g, 0x2a2422, 0.08, 0, 1.46, 0.62, 0.52, 0.12); // сиденье
    blk(g, 0x7a5233, 0.08, 0, 1.56, 0.55, 0.40, 0.08); // коврик
    blk(g, 0x241a10, 0.08, 0, 1.40, 0.13, 0.50, 0.66); // пояснялка
    // ноги всадника
    blk(g, d, 0.38, 0.24, 1.02, 0.22, 0.18, 0.72);
    blk(g, d, 0.38, -0.24, 1.02, 0.22, 0.18, 0.72);
    cylB(g, 0x2a2422, 0.34, 0.40, 0.52, 0.06, 0.42, 'z'); // стремя
    cylB(g, 0x2a2422, 0.34, -0.40, 0.52, 0.06, 0.42, 'z');
    sphB(g, 0x1a1408, 0.34, 0.40, 0.30, 0.07); // стремя-нижняя пряжка
    sphB(g, 0x1a1408, 0.34, -0.40, 0.30, 0.07);
    // туловище всадника
    blk(g, d, -0.05, 0, 1.36, 0.38, 0.38, 0.54);
    blk(g, 0x2a2422, -0.05, 0, 1.08, 0.40, 0.36, 0.14); // ремень
    blk(g, 0xd4d0c8, -0.05, 0, 1.24, 0.30, 0.30, 0.10); // нагрудник
    sphB(g, 0xe8c39e, -0.05, 0, 1.74, 0.20); // голова
    coneB(g, _shade(c, .86), -0.05, 0, 2.02, 0.22, 0.40, 'z'); // головной убор
    // руки
    sphB(g, 0xe8c39e, 0.40, 0.26, 1.46, 0.14);
    sphB(g, 0xe8c39e, -0.42, 0.26, 1.46, 0.14);
    blk(g, d, 0.40, 0.26, 1.40, 0.18, 0.26, 0.36); // рука
    blk(g, d, -0.42, 0.26, 1.40, 0.18, 0.26, 0.36); // рука
    // оружие
    blk(g, 0x2a2422, 0.46, 0, 1.46, 0.70, 0.10, 0.16, 0, 0, 0.42); // сабля/штык
    blk(g, 0x2a2422, 0.74, 0, 1.60, 0.07, 0.07, 0.14); // качалка
    // экипировка
    blk(g, _shade(c, .82), -0.05, -0.30, 1.22, 0.40, 0.16, 0.46); // ранец
    blk(g, 0x5a3a26, -0.35, 0.28, 1.18, 0.22, 0.14, 0.30); // патронташ
    blk(g, 0xd4d0c8, 0.55, 0.20, 1.10, 0.30, 0.16, 0.10); // сумка на ремне
    cylB(g, 0x2a2422, 0.30, 0, 0.35, 0.05, 0.34, 'z'); // стремя лейца лево
    cylB(g, 0x2a2422, 0.30, -0.30, 0.35, 0.05, 0.34, 'z'); // стремя лейца право
    sphB(g, 0x3a2a1a, -0.92, 0, 1.06, 0.16); // кобура
    blk(g, 0x5a3a26, 0.88, 0, 1.30, 0.07, 0.07, 0.42, 0, 0, 0.40); // орешек языка
    blk(g, 0x1c1a17, 0.15, 0, 1.58, 0.50, 0.20, 0.08); // пряжка подпружиной
    cylB(g, 0x2a2422, -0.55, 0, 1.04, 0.05, 0.22, 'z'); // штык
  } else if (k === 'art') {
    blk(g, _shade(c, .72), 0, 0, 0.34, 2.5, 0.55, 0.22); // лафет
    cylB(g, 0x333333, 1.05, 0, 0.60, 0.15, 2.3, 'x'); // ствол
    coneB(g, 0x333333, 2.10, 0, 0.60, 0.26, 0.48, 'x'); // казённая часть
    cylB(g, 0x2a2422, -1.0, 0, 0.40, 0.07, 1.1, 'x'); // прицеп
    sphB(g, 0x2a2422, -1.25, 0, 0.34, 0.13); // башмак
    wheelB(g, 0.50, 0.28, 0.18, 0.62, 0.50); wheelB(g, 0.50, 0.28, 0.18, -0.62, 0.50);
    cylB(g, 0x1c1a17, 1.05, 0, 0.78, 0.06, 0.55, 'x'); // насадка прицельной
    blk(g, 0x3a2a1a, -0.6, 0, 0.55, 0.70, 0.40, 0.16); // подставка
  } else if (k === 'tank') {
    blk(g, _shade(c, .78), 0, 0, 0.55, 4.55, 2.45, 0.85); // корпус
    blk(g, _shade(c, .62), 0, 1.34, 0.60, 4.35, 0.44, 0.85); // гусеница лево
    blk(g, _shade(c, .62), 0, -1.34, 0.60, 4.35, 0.44, 0.85); // гусеница право
    for (var i = 0; i < 5; i++) {
      wheelB(g, 0.42, 0.38, -1.35 + i * 0.72, 1.42, 0.42); wheelB(g, 0.42, 0.38, -1.35 + i * 0.72, -1.42, 0.42);
    }
    blk(g, _shade(c, .90), 0, 0, 1.28, 2.15, 1.78, 0.62); // башня
    blk(g, _shade(c, .48), -0.15, 0, 1.36, 0.78, 1.95, 0.60); // крышка башни
    blk(g, _shade(c, .62), 1.22, 0, 1.28, 1.55, 0.60, 0.60); // казённый блок
    cylB(g, 0x2a2422, 2.60, 0, 1.28, 0.15, 2.55, 'x'); // ствол
    cylB(g, 0x3a3a3c, 3.75, 0, 1.28, 0.22, 0.42, 'x'); // дульный тормоз
    cylB(g, 0x2a2a2a, -0.30, 0, 1.90, 0.045, 1.95, 'z'); // антенна
    // детали
    blk(g, _shade(c, .70), -2.15, 0, 0.55, 0.28, 1.80, 0.28); // хвостовики
    for (var s3 = -1; s3 <= 1; s3 += 2) {
      blk(g, _shade(c, .85), 0.0, s3 * 1.30, 1.02, 4.0, 0.36, 0.28); // накладки
    }
    cylB(g, 0x2a2a2a, -1.70, 1.34, 1.35, 0.09, 0.34, 'x'); // дульнопусковой газик
    cylB(g, 0x2a2a2a, -1.70, -1.34, 1.35, 0.09, 0.34, 'x');
    blk(g, 0x1c1a17, 0.4, 0, 1.66, 1.4, 1.3, 0.14); // люк башни
    blk(g, 0x1c1a17, -2.05, 0, 0.80, 0.14, 1.60, 0.30); // снятая защелка
  } else if (k === 'apc') {
    blk(g, _shade(c, .85), 0, 0, 0.48, 4.30, 1.95, 0.62); // корпус
    blk(g, _shade(c, .60), 0, 1.10, 0.78, 3.85, 0.36, 0.48); // накладка лево
    blk(g, _shade(c, .60), 0, -1.10, 0.78, 3.85, 0.36, 0.48); // накладка право
    blk(g, _shade(c, 1.10), 0, 0, 1.00, 2.00, 1.40, 0.38); // крыша
    blk(g, _glass(), 1.52, 0, 0.70, 0.45, 1.30, 0.38); // лобовое стекло
    blk(g, 0x1c1a17, 0, 0, 1.30, 0.55, 1.30, 0.14); // барьер
    cylB(g, 0x2a2422, 2.20, 0, 1.00, 0.11, 1.80, 'x'); // ствол
    cylB(g, 0x3a3a3a, 2.95, 0, 1.00, 0.16, 0.34, 'x'); // дульный тормоз
    sphB(g, 0xd4d0c8, -1.15, 0, 1.30, 0.30); // якорная кромка
    for (var j = 0; j < 2; j++) { // 4 колеса
      wheelB(g, 0.44, 0.32, 1.45, j ? 0.78 : -0.78, 0.44); wheelB(g, 0.44, 0.32, -1.45, j ? 0.78 : -0.78, 0.44);
    }
    cylB(g, 0x2a2a2a, -1.35, 0, 1.48, 0.04, 1.75, 'z'); // антенна
    // детали
    blk(g, _shade(c, .70), -1.35, 0, 1.30, 0.70, 1.30, 0.14); // пак
    blk(g, _shade(c, .78), 0, 0.98, 0.62, 2.4, 0.12, 0.32); // ступенька
    blk(g, _shade(c, .78), 0, -0.98, 0.62, 2.4, 0.12, 0.32); // ступенька
  }
  return g;
}

/* --- формирования, метки --- */
function _formation(pc, era, count, meta) {
  meta = meta || {};
  var g = new T.Group();
  g.userData = { kind: 'formation', era: era };
  var units = [];
  try {
    var s = window.G && window.G.armyx;
    if (s && Array.isArray(s.u)) {
      var ax = s.u.filter(function(u){ return u && u.l === 0; });
      ax.forEach(function(u){
        var m = Number(u.m) || 60;
        var n = Math.max(1, Math.ceil(m / 60));
        var kind = (u.t === 'cav' || u.t === 'tank' || u.t === 'art' || u.t === 'inf' || u.t === 'apc') ? u.t : 'inf';
        if (era === 1 && (kind === 'tank' || kind === 'apc')) kind = 'inf';
        for (var i = 0; i < n; i++) units.push({ kind: kind, m: m });
      });
    }
  } catch(e){}
  if (!units.length) {
    try {
      if (window.G && G.gov && G.gov.x && Array.isArray(G.gov.x.ar)) {
        var ar = G.gov.x.ar;
        var leaves = ar.filter(function(u){ return u && u.l === 0; });
        if (!leaves.length) leaves = ar;
        leaves.forEach(function(u){
          var m = Number(u.m) || 60;
          var n = Math.max(1, Math.ceil(m / 60));
          var kind = (u.t === 'cav' || u.t === 'tank' || u.t === 'art' || u.t === 'inf' || u.t === 'apc') ? u.t : 'inf';
          if (era === 1 && (kind === 'tank' || kind === 'apc')) kind = 'inf';
          for (var i = 0; i < n; i++) units.push({ kind: kind, m: m });
        });
      }
    } catch(e){}
  }
  if (!units.length) {
    var std = era === 1 ? ['inf','inf','cav','inf','inf','cav','inf','inf','art','inf']
      : era === 2 ? ['inf','inf','cav','inf','cav','inf','inf','art','inf','cav']
      : era === 3 ? ['inf','inf','tank','inf','art','inf','art','inf','inf','inf']
      : ['inf','apc','inf','tank','inf','art','inf','apc','inf','inf'];
    units = std.map(function(k){ return { kind: k, m: 60 }; });
  }
  for (var i = 0; i < units.length; i++) {
    var kind = units[i].kind;
    var u = unitModel(kind, pc, era);
    var col = i % 5, row = Math.floor(i / 5);
    u.position.set((col - 2) * 5.4, (row - 0.5) * 7.5, 0);
    u.rotation.z = 0;
    g.add(u);
  }
  return g;
}
function _unitMarker(m, era) {
  var g = new T.Group();
  g.userData = { kind: 'unit-marker', fl: [] };
  var pc = m.pc || 0x53789a;
  var count = Math.min(9, Math.max(3, Math.round(Number(m.count) || 4)));
  for (var k = 0; k < count; k++) {
    var kind = era === 1 ? (k % 3 === 2 ? 'cav' : 'inf') : era === 2 ? (k % 3 === 2 ? 'cav' : 'inf') : era === 3 ? (k % 4 === 3 ? 'tank' : 'inf') : (k % 3 === 2 ? 'apc' : 'inf');
    var u = unitModel(kind, pc, era);
    var row = Math.floor(k / 3), col = k % 3;
    u.position.set((col - 1) * 6.0, (row - 1.5) * 7.0, 0);
    g.add(u);
  }
  for (var i = 0; i < 5; i++) {
    var f = new T.Mesh(_go('fl', function(){ return new T.SphereGeometry(0.8, 8, 6); }), new T.MeshBasicMaterial({color:0xffaa33, transparent:true, opacity:.95}));
    f.position.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 16, 2);
    g.add(f); g.userData.fl.push(f);
  }
  return g;
}
function _battleGroup(m, era) {
  var g = new T.Group();
  g.userData = { kind: 'battle-group', fl: [] };
  var pc = m.pc || 0x53789a, ec = m.ec || 0x9aa080;
  var n = Math.min(5, Math.max(2, Math.round(Number(m.count) || 4)));
  var kinds = era === 1 ? ['inf','cav'] : era === 2 ? ['inf','cav','art'] : era === 3 ? ['inf','tank','art'] : ['inf','apc','tank','art'];
  for (var side = -1; side <= 1; side += 2) {
    for (var k = 0; k < n; k++) {
      var kind = kinds[(k + (side === 1 ? 1 : 0)) % kinds.length];
      if (era === 1) kind = k % 3 === 2 ? 'cav' : 'inf';
      var u = unitModel(kind, side < 0 ? pc : ec, era);
      u.position.set(side * (7.0 + (k % 2) * 3.0), (Math.floor(k / 2) - 1.5) * 5.6, 0);
      if (side > 0) u.rotation.z = Math.PI;
      g.add(u);
    }
  }
  for (var i = 0; i < 5; i++) {
    var f = new T.Mesh(_go('fl', function(){ return new T.SphereGeometry(1.0, 8, 6); }), new T.MeshBasicMaterial({color:0xffaa33, transparent:true, opacity:.95}));
    f.position.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 20, 2);
    g.add(f); g.userData.fl.push(f);
  }
  return g;
}

/* --- геометрия маркеров: точные координаты подразделения --- */
function markerPoint(m) {
  if (!m || typeof m !== 'object') return null;
  var ml = null, mn = null, direct = false;
  if (typeof m.lat === 'number' && typeof m.lng === 'number' && isFinite(m.lat) && isFinite(m.lng) && Math.abs(m.lat) <= 90 && Math.abs(m.lng) <= 180) {
    ml = m.lat; mn = m.lng; direct = true;
  } else {
    try {
      if (window.getCountryCenter) { var c = window.getCountryCenter(m.target); if (c && isFinite(c[0]) && isFinite(c[1])) { ml = c[0]; mn = c[1]; } }
    } catch(e){}
  }
  if (ml === null) return null;
  if (!direct) {
    if (m.offset === 'north') ml = ml + 2.5;
    else if (m.offset === 'south') ml = ml - 2.5;
    else if (m.offset === 'east') mn = mn + 2.5;
    else if (m.offset === 'west') mn = mn - 2.5;
  }
  var o = {};
  o.lat = ml; o.lng = mn;
  var mc = Number(m.count);
  if (isFinite(mc)) o.count = Math.max(1, Math.min(30, Math.round(mc)));
  return o;
}
function planAxes(p){ return (p && p.geo && p.geo.axes) || []; }
function armyPosition(i,a){
  if(!a) return null;
  var axes=planAxes(a);
  if(!axes.length) return null;
  var ax=axes[i%axes.length];
  var mid=null;
  if(ax&&ax.mid&&isFinite(ax.mid[0])&&isFinite(ax.mid[1])) mid=ax.mid;
  else if(ax&&ax.from&&ax.to&&isFinite(ax.from[0])&&isFinite(ax.to[0])&&isFinite(ax.from[1])&&isFinite(ax.to[1])) mid=[(ax.from[0]+ax.to[0])/2,(ax.from[1]+ax.to[1])/2];
  else return null;
  return { lat: mid[0], lng: mid[1] };
}
/* --- доступный API тестов и игры --- */

/* сплайн Катмулла-Рома по точкам [a,b] */
function crs(P,n){var out=[],i,k,t,t2,t3;for(i=0;i<P.length-1;i++){var p0=P[Math.max(0,i-1)],p1=P[i],p2=P[i+1],p3=P[Math.min(P.length-1,i+2)];for(k=0;k<n;k++){t=k/n;t2=t*t;t3=t2*t;out.push([0,1].map(function(c){return .5*(2*p1[c]+(-p0[c]+p2[c])*t+(2*p0[c]-5*p1[c]+4*p2[c]-p3[c])*t2+(-p0[c]+3*p1[c]-3*p2[c]+p3[c])*t3);}));}}out.push(P[P.length-1]);return out;}
function mkRoute(a,b,sd){var r=rg(sd),dx=b.lng-a.lng,dy=b.lat-a.lat,L=Math.hypot(dx,dy)||1,nx=-dy/L,ny=dx/L,n=L>3?3:L>1.2?2:1,P=[[a.lat,a.lng]],k,i,cum=[0],bb=[1e9,1e9,-1e9,-1e9];
 for(k=1;k<=n;k++){var t=k/(n+1),o=(r()-.5)*L*.38;P.push([a.lat+dy*t+ny*o,a.lng+dx*t+nx*o]);}P.push([b.lat,b.lng]);var pts=crs(P,8);
 for(i=0;i<pts.length;i++){if(i)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));bb=[Math.min(bb[0],pts[i][0]),Math.min(bb[1],pts[i][1]),Math.max(bb[2],pts[i][0]),Math.max(bb[3],pts[i][1])];}
 return{pts:pts,cum:cum,len:cum[cum.length-1],a:a,b:b,bb:bb};}
/* тип города: страна + эпоха + размер + индивидуальный хеш */
var PASS={'Берлин':'berlin','berlin':'berlin','Париж':'paris','paris':'paris','Лондон':'london','london':'london','Москва':'moscow','moscow':'moscow'};
function styleOf(c,e,tr){if(PASS[c.n])return PASS[c.n];var cn=(c.cn||'').toLowerCase(),h=hs(c.n);
 if(/russia|soviet|ussr/.test(cn))return e>=3?'soviet':(tr===0||h%3===0?'medi':'central');
 if(/united states|america|usa|canada|australia|zealand/.test(cn))return e===1&&tr<2&&h%2?'central':'amer';
 if(/franc|belg/.test(cn))return'paris';
 if(/britain|kingdom|england|scotland|ireland|wales/.test(cn))return'brit';
 if(e>=4&&tr>=2)return'modern';
 if(tr>=1&&e>=2&&h%4===0)return'indus';
 if(tr===0||(e===1&&h%3===0&&tr<2))return'medi';
 return h%3===1&&tr<2?'medi':'central';}
var STY={berlin:{t1:[20,20,20,20,20,10,0],t2:[20,7,7,10,0],pw:[0xd2c6ae,0xc2b69e,0xb59a7e,0x9a5b45,0xcdbfa4],pr:[0x55555a,0x4d4a48,0x5a5058]},
 london:{t1:[21],t2:[21,21,7,0],pw:[0xb89a6a,0xa88a5a,0x9a5b45,0xb08a60],pr:[0x4d5058,0x5c5f66]},
 moscow:{t1:[22,22,22,22,12,2,5],t2:[22,7,7,8,19],pw:[0xe8d9a0,0xe0cf8f,0xd8d2b8,0xc9b48c,0xe6c9a0],pr:[0x4a8a6a,0x5e8a72,0x7a8088]},
medi:{t1:[0,0,11,11,10,3,2,1],t2:[0,7,7,8,1],pw:[0xd8c8a8,0xc9b48c,0xb8a58a,0xcdb59a,0xa89478,0x9a5b45],pr:[0xa5532f,0x8f4a30,0x7a4a3a,0x5a4a44]},
 central:{t1:[10,10,10,14,2,0,13,1,6,12],t2:[7,7,8,10,0],pw:[0x9a5b45,0xc8b894,0xb8a58a,0xd2c6ae,0x8f5545,0xc9b48c],pr:[0xa5532f,0x8f4a30,0x6c5a52,0x5a4a44]},
 paris:{t1:[14,14,14,14,14,14,12],t2:[14,14,7,9],pw:[0xe3d9c3,0xdcd2bb,0xd2c8b0,0xe8e0cc],pr:[0x8a919c,0x7e8590,0x969da8]},
 brit:{t1:[15,15,15,15,0,4,1],t2:[15,15,7,0],pw:[0x9a5b45,0x8a4f3c,0xa6664e,0x7d4a3a],pr:[0x4d5058,0x5c5f66,0x6a4a40]},
 amer:{t1:[0,10,1,4,18],t2:[7,9,8,0,1],pw:[0xa9604a,0xc9c0b0,0xd8d0c0,0xb8a58a],pr:[0x6c6a68,0x5a5856]},
 indus:{t1:[10,15,0,18,7],t2:[7,8,18,0],pw:[0x7a4a3a,0x8a5a48,0x6a6058,0x8f5545],pr:[0x5a5856,0x6c6a68]},
 soviet:{t1:[10,0,14,2],t2:[7,7,8,19],pw:[0xc9c2b0,0xb8b2a4,0xd0c8b0,0xaaa59a],pr:[0x6a6a66,0x7a4a3a]},
 modern:{t1:[10,0,14],t2:[9,9,7,1,0,8],pw:null,pr:null}};
function mkCity(c,e,lod){var r=rg(hs(c.n)),tr=tier(c),Rr=[14,22,32,48][tr],B=new GB(r),Bt=new GB(r),i,j,sty=styleOf(c,e,tr),S=STY[sty],lay=({medi:'org',brit:'org',london:'org',paris:'rad',moscow:'rad',soviet:'plan'})[sty]||'grid',rad=lay==='rad',ang=r()*TP,ca=Math.cos(ang),sa=Math.sin(ang),nz=[r()*9,r()*9,r()*9],
 W=(e<=2||sty==='paris'||sty==='moscow'&&e<=3)&&S.pw?S.pw:PW[e],RF=(e<=2||sty==='moscow'&&e<=3)&&S.pr?S.pr:PR[e],hi=lod>=1,hh=lod>=2,ia=r()*TP,iw=(sty==='indus'?2.2:.9)+r()*.8,parks=[],sp=[],paths=[],blocks=[],bnd=[],rings=[],OV=null,road=B.k(e<=2?0x8a8272:0x5e5e60,.03),SW=0xb0aa9c,fach=/germ|austr|czech|pol|swit|neth|denm|belg/i.test(c.cn||''),
 hv=hs(c.n+'v'),T1=(e<=2?S.t1:S.t2).map(function(t){return t===11&&!fach?10:t;}),gs=(({amer:9.6,modern:7.6,berlin:8.4})[sty]||6.4)*(.9+(hv%5)*.05);
 function fn(x,y){return(Math.sin(x*.21+nz[0])+Math.sin(y*.19+nz[1])+Math.sin((x+y)*.13+nz[2]))/3;}
 function inPark(x,y,m){return parks.some(function(p){return Math.hypot(x-p[0],y-p[1])<p[2]+m;});}
 function pol(a,q){return[Math.cos(a)*q,Math.sin(a)*q];}
 function pt(){return pk(T1,r);}
 for(i=0;i<tr+2;i++){var pa=r()*TP,pd=(.25+r()*.55)*Rr;parks.push([Math.cos(pa)*pd,Math.sin(pa)*pd,2+r()*(2+tr)]);}
 /* --- железная дорога: сплайны с поворотами, несколько веток к вокзалу, ответвление в промзону --- */
 var as=r()*TP,sr=Math.max(Rr*.3,8.5),S0=pol(as,sr),RS=[],lines=[],nl=tr>=3?3:tr>=2?2:1,YC=null,sm;
 for(i=0;i<nl;i++){var sg=i%2?-1:1,w1=1+i*.35;sm=crs([pol(as-1.25*sg*w1,Rr*1.5),pol(as-.6*sg*w1,Rr*.8),pol(as-.2*sg,sr*1.12),S0,pol(as+.22*sg,sr*1.12),pol(as+.65*sg*w1,Rr*.85),pol(as+1.3*sg*w1,Rr*1.5)],6);lines.push(sm);RS=RS.concat(sm);}
 if(tr>=1||sty==='indus'){YC=pol(ia+iw/2,Rr*.72);var j0=lines[0][Math.floor(lines[0].length*.25)];sm=crs([j0,[(j0[0]+YC[0])/2-(YC[1]-j0[1])*.25,(j0[1]+YC[1])/2+(YC[0]-j0[0])*.25],YC],6);lines.push(sm);RS=RS.concat(sm);}
 function dRail(x,y){var m=1e9,k;for(k=0;k<RS.length;k++){var q=Math.hypot(x-RS[k][0],y-RS[k][1]);if(q<m)m=q;}if(YC)m=Math.min(m,Math.hypot(x-YC[0],y-YC[1])-5);return m;}
 /* --- каркас кварталов зависит от типа города --- */
 if(rad){var ns=sty==='paris'?12+tr:sty==='moscow'?6:8+(hv%3)+tr*2,step=sty==='moscow'?6:5;for(i=0;i<ns;i++)sp.push((i+r()*.5)/ns*TP);
  for(var rho=step*.9;rho<Rr*1.35;rho+=step*(rho<Rr*.3?1:1.12)){var st=step*(rho<Rr*.3?1:1.12),m=Math.max(5,Math.round(TP*rho/6.2));rings.push([rho,st]);
   for(j=0;j<m;j++){var th=(j+.5+(r()-.5)*.3)/m*TP,bad=sp.some(function(s){var q=((th-s)%TP+TP)%TP;return Math.min(q,TP-q)*rho<2.7;}),x=rho*Math.cos(th),y=rho*Math.sin(th);
    if(bad||rho>Rr*(1+.35*fn(x,y)))continue;blocks.push({x:x,y:y,w:Math.min(6.2,Math.max(2.6,TP*rho/m-1.5)),d:st-1.4,a:th+Math.PI/2});bnd.push([rho,st,j/m*TP]);}}
  sp.forEach(function(s){paths.push([s,0]);});}
 else if(lay==='org'){var cs=4.0,no=Math.ceil(Rr*1.4/cs);for(i=-no;i<=no;i++)for(j=-no;j<=no;j++){var X=i*cs+Math.sin(j*1.7+nz[0])*.8,Y=j*cs+Math.sin(i*1.3+nz[1])*.8,x3=X*ca-Y*sa,y3=X*sa+Y*ca;if(Math.hypot(x3,y3)>Rr*(1+.35*fn(x3,y3))||r()<.03)continue;
   blocks.push({x:x3,y:y3,w:2.6+r()*1.0,d:2.4+r()*.9,a:ang+fn(x3*1.3,y3*1.3)*.5});}paths.push([ang,0,1.5]);paths.push([ang+Math.PI/2,0,1.5]);}
 else if(lay==='plan'){var mw=15,md=11,np=Math.ceil(Rr*1.4/mw);for(i=-np;i<=np;i++)for(j=-np;j<=np;j++){var X2=i*mw,Y2=j*md,x4=X2*ca-Y2*sa,y4=X2*sa+Y2*ca;if(Math.hypot(x4,y4)>Rr*(1+.25*fn(x4,y4)))continue;blocks.push({x:x4,y:y4,w:mw-3.6,d:md-3.6,a:ang,big:1});}
  for(i=-np;i<=np;i++){paths.push([ang,(i+.5)*md,3.4]);paths.push([ang+Math.PI/2,(i+.5)*mw,3.4]);}paths.push([ang,0,4.2]);}
 else{var n=Math.ceil(Rr*1.4/gs);for(i=-n;i<=n;i++)for(j=-n;j<=n;j++){var av=sty==='berlin'&&(j===0||j===1),X3=i*gs,Y3=j*gs+(av?(j?.7:-.7):0),x2=X3*ca-Y3*sa,y2=X3*sa+Y3*ca;if(Math.hypot(x2,y2)>Rr*(1+.35*fn(x2,y2)))continue;blocks.push({x:x2,y:y2,w:gs-1.5,d:gs-1.5-(av?1.4:0),a:ang});}
  for(i=-n;i<=n;i++){var aw=i%4===0?(sty==='amer'?3.2:2.4):1.5;paths.push([ang,(i+.5)*gs,sty==='berlin'&&i===0?4.2:aw]);paths.push([ang+Math.PI/2,(i+.5)*gs,aw]);}}
 function fls(core,d){var t=r(),f=sty==='berlin'?(core?5:4)+(t*2|0):sty==='london'?3+(t*2|0):sty==='moscow'&&e<=2?(core?4:3)+(t*2|0):sty==='paris'?(core?6:5)+(t*2|0):sty==='brit'?2+(t*2|0):sty==='medi'?2+(t*3|0):0;if(f&&e<=2)return f;
  if(e===1)return core?3+(t*3|0):2+(t*3|0);if(e===2)return core?(t<.12&&tr>=2?9+(r()*6|0):4+(t*4|0)):3+(t*3|0);if(e===3)return core?(t<.1&&tr>=2?10+(r()*10|0):5+(t*4|0)):4+(t*5|0);
  return core?(tr>=3?8+(Math.pow(Math.max(0,1-d/.3),1.5)*38*t|0):tr===2?6+(t*t*20|0):4+(t*8|0)):(tr>=2?4+(t*10|0):3+(t*5|0));}
 /* --- библиотека архитектуры: 20 типов зданий --- */
 function bld(t,x,y,w,d,a,fl){var h=fl*FL,wc=OV?OV[0]:B.k(pk(W,r)),rf=OV?OV[1]:B.k(pk(RF,r)),z=.2+h,lw=Math.max(w,d),sw=Math.min(w,d),al=w>=d?a:a+1.5708,co=Math.cos(a),si=Math.sin(a),k,dk=B.k(0xe6dfce,.03),ca2=Math.cos(al),sa2=Math.sin(al);
  if(t===9){B.box(x,y,.2,w,d,h,a,B.k(pk(GL,r),.08),2.2);B.box(x,y,z,w*.6,d*.6,.5,a,B.k(0x70767d),0);return;}
  if(t===11){Bt.box(x,y,.2,w,d,h,a,B.k(0xffffff,.05),1);B.gable(x,y,z,lw,sw,sw*.6,al,rf,B.k(0xe6dcc4));return;}
  if(t===18){B.box(x,y,.2,w,d,h*.6,a,wc,.5);for(k=0;k<3;k++)B.gable(x+(k-1)*lw/3*ca2,y+(k-1)*lw/3*sa2,.2+h*.6,sw,lw/3,.6,al+1.5708,rf,wc);return;}
  if(t===19){B.box(x,y,.2,w*1.5,d*.55,h,a,wc,1.6);B.box(x,y,.2,w*.25,d*.7,h+.6,a,dk,0);return;}
  B.box(x,y,.2,w,d,h,a,wc,1.2);
  if(t===20){B.box(x,y,.2,w+.08,d+.08,.4,a,B.k(0x6a6258),0);B.box(x,y,z-.1,w+.12,d+.12,.1,a,dk,0);B.pyr(x,y,z,w*1.02,d*1.02,sw*.22,a,rf);if(hh)B.box(x+w*.2*co,y+w*.2*si,z+sw*.1,.35,.35,.8,0,B.k(0x7a3b2c),0);return;}
  if(t===21){B.box(x,y,.2,w+.05,d+.05,FL*1.1,a,B.k(0xe8e2d4,.03),0);B.box(x,y,z,w,d,.16,a,B.k(0x55555a),0);if(hh){for(k=-1;k<=1;k+=2)B.box(x+k*w*.22*co-(-d*.3)*si,y+k*w*.22*si+(-d*.3)*co,z+.1,.3,.3,.7,0,B.k(0x7a3b2c),0);if(fl>=3)B.box(x+(d/2+.12)*si,y-(d/2+.12)*co,.2+FL*1.2,w*.6,.26,FL*2,a,B.k(0xe8e2d4,.03),0);}return;}
  if(t===22){B.box(x,y,z-.14,w+.1,d+.1,.14,a,dk,0);B.pyr(x,y,z,w*1.03,d*1.03,sw*.3,a,rf);if(hh&&w>2)B.gable(x,y,z-.05,w*.38,.5,.45,a,rf,wc);return;}
  if(t===7||t===8){B.box(x,y,z,w,d,.12,a,B.k(0x5c5a58),0);if(t===8||r()<.4)B.box(x+w*.2*co,y+w*.2*si,z+.12,1,.8,.6,a,B.k(0x6e6a66),0);return;}
  if(e<=3&&(t===10||t===12||t===14||t===13)){B.box(x,y,.2,w+.1,d+.1,.22,a,B.k(0x8a8478),0);B.box(x,y,z-.12,w+.12,d+.12,.12,a,dk,0);}
  if(t===1||t===4)B.pyr(x,y,z,w*1.04,d*1.04,sw*(t===4?.55:.5),a,rf);
  else if(t===14){B.mans(x,y,z,w+.1,d+.1,1.1,a,rf,.65);if(hh)for(k=-1;k<=1;k+=2)B.box(x+k*w*.3*co,y+k*w*.3*si,z+.9,.3,.3,.7,0,B.k(0xcfc2a8),0);}
  else if(t===13){B.gable(x,y,z,lw,sw,sw*.95,al,rf,wc);[[1,1],[-1,1],[1,-1],[-1,-1]].forEach(function(q){B.pyr(x+(q[0]*w/2*.95)*co-(q[1]*d/2*.95)*si,y+(q[0]*w/2*.95)*si+(q[1]*d/2*.95)*co,z,.7,.7,2.2,a,B.k(0x4a4a50));});}
  else if(t===12){B.gable(x,y,z,lw,sw,sw*.4,al,rf,wc);B.lathe(x,y,z+sw*.35,[[sw*.35,0],[sw*.35,.3],[sw*.22,1.1],[0,1.8]],8,B.k(0x5d8a6a,0));}
  else if(t===5){B.gable(x,y,z,lw,sw,sw*.35,al,rf,wc);if(hh)for(k=0;k<4;k++){var cx=(k-1.5)*w*.22,cy2=-d/2-.35;B.lathe(x+cx*co-cy2*si,y+cx*si+cy2*co,.2,[[.2,0],[.17,h*.9]],6,B.k(0xe4dfd2,.03));}}
  else if(t===6){B.gable(x,y,z,lw,sw,sw*.4,al,rf,wc);B.gable(x,y,z-.05,sw*.8,sw*.8,sw*.5,al+1.5708,rf,wc);}
  else B.gable(x,y,z,lw,sw,sw*(e===1?.55:.45),al,rf,wc);
  if(t===2){var tx=x+(w/2-.35)*co-(d/2-.35)*si,ty=y+(w/2-.35)*si+(d/2-.35)*co;B.lathe(tx,ty,.2,[[.4,0],[.4,h+.9],[.55,h+.9],[0,h+2.4]],7,B.k(0xcfc3a8,.05));}
  if(t===4)B.box(x,y,.18,w+1,d+1,.05,a,B.k(0x86a063,.1),0);
  {for(k=1;k<fl&&fl>=3&&t!==15;k+=2)B.box(x+(d/2+.12)*si,y-(d/2+.12)*co,.2+k*FL,w*.55,.28,.07,a,B.k(0xcfc9ba,.04),0);
   if(e<=3&&(r()<.6||t===15))B.box(x+lw*.25*ca2,y+lw*.25*sa2,z+sw*.2,.35,.35,.9,0,B.k(0x7a3b2c),0);}}
 function perim(b,core,d){var al=b.a,co=Math.cos(al),si=Math.sin(al),f0=fls(core,d),ter=sty==='london',cont=sty==='paris'||sty==='berlin',bdp=Math.min(cont?2.5:2.2,b.d*(cont?.48:.44)),s,xx,lx,ly,w,px,py,fl,tp,nw=sty==='medi'?.9+r()*1.1:1.3+r()*1.3;
  B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,al,B.k(SW,.05),0);
  if(f0>=9||(e===4&&core&&tr>=2&&f0>=8)){tower(b.x,b.y,b.w*.75,b.d*.75,al,f0);return;}
  B.box(b.x,b.y,.27,b.w-.1,b.d-bdp*2,.02,al,B.k(ter||r()<.5?0x7d8a60:0x8d887a,.1),0);
  for(s=-1;s<=1;s+=2){ly=s*(b.d/2-bdp/2);xx=-b.w/2;tp=ter?21:sty==='paris'?14:sty==='berlin'?20:pt();OV=(tp===15||tp===19||tp===21||(tp===14&&sty==='paris'))?[B.k(pk(W,r),.06),B.k(pk(RF,r),.04)]:null;fl=Math.max(2,f0);
   while(xx<b.w/2-.7){w=Math.min(ter?1.05:sty==='medi'?.9+r()*1.1:(cont?1.6+r()*.6:(tp===15?1.15:1.3+r()*1.3)),b.w/2-xx);lx=xx+w/2;px=b.x+lx*co-ly*si;py=b.y+lx*si+ly*co;bld(OV||sty==='berlin'?tp:pt(),px,py,w-(ter?.02:.08),bdp,al+(s>0?Math.PI:0),Math.max(2,fl+(OV?0:(r()<.25?1:0)-(r()<.2?1:0))));xx+=w;}OV=null;}
  if(b.d>3.8&&b.w>3.2&&!ter)for(s=-1;s<=1;s+=2){lx=s*(b.w/2-bdp/2);xx=-b.d/2+bdp;while(xx<b.d/2-bdp-.7){w=Math.min(cont?1.7:nw,b.d/2-bdp-xx);ly=xx+w/2;px=b.x+lx*co-ly*si;py=b.y+lx*si+ly*co;bld(cont?(sty==='paris'?14:20):pt(),px,py,w-.08,bdp,al+s*1.5708,Math.max(2,f0));xx+=w;}}
  if(cont&&b.w>3.6&&b.d>3.6)bld(7,b.x,b.y,b.w*.3,b.d*.22,al,3);
  if(b.d>3.4)for(s=0;s<(ter?3:2);s++)B.lathe(b.x+(r()-.5)*b.w*.6*co,b.y+(r()-.5)*b.w*.6*si,.3,[[.5,0],[.35,.9],[0,2]],5,B.k(0x3f6e34,.3));}
 function micro(b,core,d){var al=b.a,co=Math.cos(al),si=Math.sin(al),s,k;B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,al,B.k(SW,.05),0);B.box(b.x,b.y,.27,b.w-.2,b.d-.2,.02,al,B.k(0x7d8a60,.1),0);
  if(core&&e>=3&&r()<.5){tower(b.x,b.y,b.w*.45,b.d*.45,al,12+(r()*6|0));return;}
  for(s=-1;s<=1;s++){var ly=s*b.d*.3;for(k=0;k<2;k++){var lx=(k-.5)*b.w*.5;bld(r()<.5?7:19,b.x+lx*co-ly*si,b.y+lx*si+ly*co,b.w*.38,1.7,al,5+(r()*4|0));}}
  B.box(b.x+b.w*.3*co,b.y+b.w*.3*si,.28,2.4,1.8,1,al,B.k(0xd0c8b0),1);if(hh)for(k=0;k<6;k++)B.lathe(b.x+(r()-.5)*b.w*.8*co,b.y+(r()-.5)*b.w*.8*si,.3,[[.5,0],[.35,.9],[0,2]],5,B.k(0x3f6e34,.3));}
 function subur(b,d){var al=b.a,co=Math.cos(al),si=Math.sin(al);if(r()<(d-.8)*1.5)return;B.box(b.x,b.y,.2,b.w+.4,b.d+.4,.04,al,B.k(0x86a063,.12),0);
  var rn=b.d>3.4?2:1,s,xx,w,ly,lx;for(s=0;s<rn;s++){ly=rn===2?(s?1:-1)*b.d*.27:0;xx=-b.w/2+.6;while(xx<b.w/2-.6){w=1.2+r()*.7;if(r()<.85){lx=xx+w/2;bld(r()<.8?0:4,b.x+lx*co-ly*si,b.y+lx*si+ly*co,w,1.2+r()*.5,al,2+(r()<.25?1:0));}
   if(r()<.5)B.lathe(b.x+(xx+w+.3)*co-ly*si,b.y+(xx+w+.3)*si+ly*co,.24,[[.5,0],[.35,.9],[0,2]],5,B.k(0x3f6e34,.3));xx+=w+.5+r()*.5;}}}
 function church(b){var al=b.a,k0=B.k(e<=2&&fach?0x8f5545:0xd8cfb8,.05),co=Math.cos(al),si=Math.sin(al),tx=b.x-b.w*.3*co,ty=b.y-b.w*.3*si;B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,al,B.k(SW,.04),0);B.box(b.x,b.y,.27,b.w*.55,b.d*.45,3.2,al,k0,1);B.gable(b.x,b.y,3.47,b.w*.55,b.d*.45,1.2,al,B.k(0x7a4a38),k0);B.box(tx,ty,.27,1.2,1.2,6.5,al,k0,1);
  if(/russia/i.test(c.cn||'')&&e<=3)B.lathe(tx,ty,6.77,[[.5,0],[1.1,.9],[.8,1.9],[0,3.3]],8,B.k(0xd4af37,0));else B.pyr(tx,ty,6.77,1.3,1.3,3,al,B.k(0x4a5a52));}
 function ratusha(b){var al=b.a,k0=B.k(0xcfc2a8,.04);B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,al,B.k(SW,.04),0);B.box(b.x,b.y,.27,b.w*.9,b.d*.6,2.6,al,k0,1.1);B.gable(b.x,b.y,2.87,b.w*.9,b.d*.6,1.1,al,B.k(0x7a4a38),k0);B.box(b.x,b.y,.27,1.4,1.4,8,al,k0,1);B.pyr(b.x,b.y,8.27,1.5,1.5,2.4,al,B.k(0x4a5a52));}
 function tower(x,y,w,d,a,fl){var h=fl*FL,gc=B.k(pk(GL,r),.1);B.box(x,y,.2,w*1.25,d*1.25,.3,a,B.k(0xaab2ba),0);
  if(e===4){B.box(x,y,.2,w,d,h*.7,a,gc,2.4);B.box(x,y,.2+h*.7,w*.72,d*.72,h*.22,a,gc,2.4);B.box(x,y,.2+h*.92,w*.45,d*.45,h*.08,a,gc,2.4);B.box(x,y,.2+h,w*.2,d*.2,.9,a,B.k(0x70767d),0);if(r()<.5)B.lathe(x,y,.2+h+.9,[[.12,0],[.06,3]],4,B.k(0xcccccc,0));}
  else{var wc=B.k(pk(W,r));B.box(x,y,.2,w,d,h*.55,a,wc,1.3);B.box(x,y,.2+h*.55,w*.75,d*.75,h*.25,a,wc,1.3);B.box(x,y,.2+h*.8,w*.5,d*.5,h*.2,a,wc,1.3);B.pyr(x,y,.2+h,w*.5,d*.5,2.2,a,B.k(0x5a6a5a));}}
 function indus(b){var k,nn=1+(r()*2|0);B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.05,b.a,B.k(0x77736c,.06),0);
  for(k=0;k<nn;k++){var hx=b.x+(r()-.5)*b.w*.5,hy=b.y+(r()-.5)*b.d*.5,w=b.w*.7,d=b.d*(.5+.2*r());if(r()<.4)bld(18,hx,hy,w,d,b.a,3);else{var h=(2+r()*2)*FL*2,wc=B.k(r()<.5?0x8a5a48:0x9a9086);B.box(hx,hy,.2,w,d,h,b.a,wc,.7);
   if(e<=3)B.gable(hx,hy,.2+h,w,d,.7,b.a,B.k(0x6c6a68),wc);else B.box(hx,hy,.2+h,w*.9,d*.9,.15,b.a,B.k(0x5c5a58),0);}}
  if(r()<.55)B.lathe(b.x+b.w*.3,b.y,.2,[[.45,0],[.3,6+r()*4],[.4,6.4+r()*4]],8,B.k(0x8a4a38,.1));if(e>=3&&hh&&r()<.5)B.lathe(b.x-b.w*.3,b.y,.2,[[1,0],[1,2],[0,2.3]],8,B.k(0xa0a4a8));}
 var chs={},rat=-1;for(i=0;i<1+tr*2;i++)chs[(r()*blocks.length*.7)|0]=1;
 blocks.forEach(function(b,ix){var x=b.x,y=b.y,d=Math.hypot(x,y)/Rr;if(d>1.45||inPark(x,y,1.2)||dRail(x,y)<2.4)return;
  if(sty==='moscow'&&Math.hypot(x,y)<12)return;var core=d<.26+(tr>=2?.06:0),ind=e>=2&&tr>=1&&((Math.atan2(y,x)-ia+TP*2)%TP)<iw&&d>.42&&d<1.1;
  if(rat<0&&tr>=1&&e<=3&&d>.12&&d<.4){rat=ix;return ratusha(b);}
  if(chs[ix]&&e<=3&&d<.9)return church(b);if(ind)return indus(b);if(b.big||(sty==='moscow'&&e>=3&&d>.5))return micro(b,core,d);
  if(sty==='amer'&&!core&&d>.4)return subur(b,.62);
  var sb=tr>=2?.88:.62;if(d>sb||(tr===0&&d>.5))return subur(b,Math.max(d,sb));
  perim(b,core,d);});
 if(sty==='moscow'&&e===3)for(i=0;i<4;i++){var qa=pol(i*TP/4+.4,Rr*.5);tower(qa[0],qa[1],3.2,3.2,0,22);}
 if(sty==='moscow'&&e===4){var cb=pol(as+Math.PI,Rr*.55);for(i=0;i<9;i++)tower(cb[0]+(r()-.5)*9,cb[1]+(r()-.5)*9,2+r()*1.3,2+r()*1.3,r()*3,24+(r()*22|0));}
 for(i=0;i<Rr*1.3;i++){var fa=r()*TP,fd=Rr*(1.1+r()*.8),fx=Math.cos(fa)*fd,fy=Math.sin(fa)*fd,fq=r();if(dRail(fx,fy)<3)continue;
  if(fq<.3){bld(0,fx,fy,1.8,1.3,fa,2);B.box(fx+2,fy,.2,2.4,1.6,1.2,fa,B.k(0x8a6a4a),.6);B.gable(fx+2,fy,1.4,2.4,1.6,.8,fa,B.k(0x6a4a3a),B.k(0x8a6a4a));B.disc(fx,fy,2.4,.14,B.k(0x9c8f6a,.1),8);}
  else if(fq<.75)B.box(fx,fy,.1,4+r()*6,3+r()*4,.04,fa,B.k(pk([0xb9a86a,0x8aa05a,0x9c8f5a,0xa8b070],r),.1),0);
  else B.lathe(fx,fy,.1,[[.6,0],[.4,1.2],[0,2.6]],5,B.k(0x3f6e34,.3));}
 /* --- улицы, рельсы, вокзал, депо, сортировочная --- */
 {var zr=sty==='berlin'&&e<=3?1.3:0;function avn(A,o,wd,t0,t1,st){var cA=Math.cos(A),sA=Math.sin(A),t,sd;for(t=t0;t<=t1;t+=st)for(sd=-1;sd<=1;sd+=2){var oo=o+sd*(wd/2+.5);B.lathe(cA*t-sA*oo,sA*t+cA*oo,.2,[[.55,0],[.4,1.1],[0,2.3]],5,B.k(0x3f6e34,.3));}}
  lines.forEach(function(sm2){var k;for(k=0;k<sm2.length-1;k++){var A=sm2[k],Bq=sm2[k+1],dx=Bq[0]-A[0],dy=Bq[1]-A[1],l=Math.hypot(dx,dy)||1,nx=-dy/l,ny=dx/l;B.rib(A[0],A[1],Bq[0],Bq[1],1.7,.15+zr,B.k(0x6a6258,.04));if(zr)B.box((A[0]+Bq[0])/2,(A[1]+Bq[1])/2,.2,l+.15,2.3,zr,Math.atan2(dy,dx),B.k(0x8a5a48,.05),.7);
   [-.5,.5].forEach(function(o){B.rib(A[0]+nx*o,A[1]+ny*o,Bq[0]+nx*o,Bq[1]+ny*o,.14,.19+zr,B.k(0xb8b0a8,0));});}});
  var l0=lines[0],ks=0,bs=1e9;l0.forEach(function(p,k){var q=Math.hypot(p[0]-S0[0],p[1]-S0[1]);if(q<bs&&k>0&&k<l0.length-1){bs=q;ks=k;}});
  var tx=l0[ks+1][0]-l0[ks-1][0],ty=l0[ks+1][1]-l0[ks-1][1],tl=Math.hypot(tx,ty)||1,ta=Math.atan2(ty,tx),nx2=-ty/tl,ny2=tx/tl,sk0=B.k(0xcfc2a8),sk1=B.k(0x6e7a80);
  [-1,1].forEach(function(sd){B.box(S0[0]+nx2*2.4*sd,S0[1]+ny2*2.4*sd,.2,11,1.1,.35,ta,B.k(0xb5aea0),0);});
  B.box(S0[0]+nx2*5.4,S0[1]+ny2*5.4,.2,10,3.4,2.6,ta,sk0,.9);B.gable(S0[0]+nx2*5.4,S0[1]+ny2*5.4,2.8,10,3.4,1.3,ta,sk1,sk0);
  if(tr>=2){B.box(S0[0]-nx2*5.4,S0[1]-ny2*5.4,.2,10,3.4,2.2,ta,sk0,.9);B.gable(S0[0]-nx2*5.4,S0[1]-ny2*5.4,2.4,10,3.4,1.1,ta,sk1,sk0);B.box(S0[0]+nx2*5.4,S0[1]+ny2*5.4,.2,1.3,1.3,7,ta,sk0,1);B.pyr(S0[0]+nx2*5.4,S0[1]+ny2*5.4,7.2,1.5,1.5,2,ta,B.k(0x4a5a52));}
  if(YC){var ya=ia+iw/2+1.5708,yc=Math.cos(ya),ys=Math.sin(ya),nt=sty==='indus'?4:2,k;
   for(k=-nt;k<=nt;k++){var ox=-ys*k*1.2,oy=yc*k*1.2;B.rib(YC[0]+ox-yc*5,YC[1]+oy-ys*5,YC[0]+ox+yc*5,YC[1]+oy+ys*5,1.0,.15,B.k(0x6a6258,.04));B.rib(YC[0]+ox-yc*5,YC[1]+oy-ys*5,YC[0]+ox+yc*5,YC[1]+oy+ys*5,.14,.19,B.k(0xb8b0a8,0));
    if(hh&&r()<.6){var wg=(r()-.5)*7;B.box(YC[0]+ox+yc*wg,YC[1]+oy+ys*wg,.2,2.2,.9,.8,ya,B.k(pk([0x7a5233,0x4a4a4a,0x8a3a2a],r),.1),0);}}
   B.box(YC[0]-ys*(nt+2)*1.2,YC[1]+yc*(nt+2)*1.2,.2,8,3,1.6,ya+1.5708,B.k(0x8a5a48),.6);B.gable(YC[0]-ys*(nt+2)*1.2,YC[1]+yc*(nt+2)*1.2,1.8,8,3,.9,ya+1.5708,B.k(0x5c5a58),B.k(0x8a5a48));}
  bnd.forEach(function(q){var th=q[2],c0=Math.cos(th),s0=Math.sin(th),r0=q[0]-q[1]/2,r1=q[0]+q[1]/2;B.rib(c0*r0,s0*r0,c0*r1,s0*r1,1.1,.12,road);});
  rings.forEach(function(q){var rr=q[0]+q[1]/2,a0,a1;for(j=0;j<32;j++){a0=j/32*TP;a1=(j+1)/32*TP;B.rib(rr*Math.cos(a0),rr*Math.sin(a0),rr*Math.cos(a1),rr*Math.sin(a1),sty==='moscow'?2.6:1.5,.12,road);}});
  sp.forEach(function(s){var sw2=sty==='paris'?3.2:2.2;B.rib(Math.cos(s)*(sty==='moscow'?13:sty==='paris'?5:0),Math.sin(s)*(sty==='moscow'?13:sty==='paris'?5:0),Math.cos(s)*Rr*1.4,Math.sin(s)*Rr*1.4,sw2,.13,road);if(sty==='paris'||sty==='moscow')avn(s,0,sw2,5,Rr*1.3,hh?2.6:4.8);});
  if(!rad)paths.forEach(function(p){var A=p[0],o=p[1],cA=Math.cos(A),sA=Math.sin(A),Lg=Rr*1.45;B.rib(-cA*Lg-sA*o,-sA*Lg+cA*o,cA*Lg-sA*o,sA*Lg+cA*o,p[2],.12,road);if(sty==='berlin'&&p[2]>=4)avn(A,o,p[2],-Lg,Lg,hh?2.6:4.8);});
  if(lay==='org'){var pp=[],q2;for(j=0;j<26;j++){q2=Rr*.6*(1+.2*fn(Math.cos(j/26*TP)*9,Math.sin(j/26*TP)*9));pp.push([Math.cos(j/26*TP)*q2,Math.sin(j/26*TP)*q2]);}B.poly(pp,.11,road);}
  B.disc(0,0,tr>=2?5.5:3.8,.3,B.k(0xbdb6a4,.04),10);
  parks.forEach(function(p){B.disc(p[0],p[1],p[2],.23,B.k(0x6f8f4a,.12),12);var nt2=hh?Math.round(p[2]*p[2]*.8):Math.round(p[2]*.8),k;
   for(k=0;k<nt2;k++){var ta2=r()*TP,td=Math.sqrt(r())*p[2]*.9;B.lathe(p[0]+Math.cos(ta2)*td,p[1]+Math.sin(ta2)*td,.2,[[.55,0],[.4,1.1],[0,2.3]],5,B.k(0x3f6e34,.3));}});}
 /* --- достопримечательности --- */
 var kind=({'Париж':'eiffel','Лондон':'clock','Москва':'kremlin','Берлин':e>=3?'tv':'cath','Вашингтон':'obelisk'})[c.n]||(tr>=2?['cath','palace','clock','obelisk'][hs(c.n+'l')%4]:'church'),sc_=tr>=2?1:.7,k0=B.k(0xd8cfb8,.05);
 if(kind==='eiffel'){B.fr(0,0,.2,8,2.6,13,B.k(0x6b5b4a,.04),0);B.fr(0,0,13.2,2.6,1,7,B.k(0x6b5b4a,.04),0);B.lathe(0,0,20.2,[[.4,0],[.12,5]],6,B.k(0x6b5b4a,0));}
 else if(kind==='clock'){B.box(0,0,.2,2.4,2.4,13,0,k0,.9);B.pyr(0,0,13.2,2.8,2.8,3.5,0,B.k(0x5a6a5a));B.box(-6,0,.2,12,3.2,3,0,k0,1.2);B.gable(-6,0,3.2,12,3.2,1.2,0,B.k(0x6a727a),k0);}
 else if(kind==='obelisk'){B.fr(0,0,.2,1.8,.9,16,B.k(0xf0ede4,0),0);B.pyr(0,0,16.2,.9,.9,1.3,0,B.k(0xf0ede4,0));B.box(7,0,.2,9,4,3,0,k0,1);B.lathe(7,0,3.2,[[2.2,0],[2.2,.5],[1.6,1.6],[.5,2.6],[0,3]],10,B.k(0xe8e4da,0));}
 else if(kind==='kremlin'){var rd=B.k(0xa8402f,.05),gr=B.k(0x4a8a6a,0),gd=B.k(0xd4af37,0),cm=B.k(0xe6dcb4,.03);B.poly([[-11,-8],[11,-8],[11,8],[-11,8]],.12,B.k(0xbdb6a4,.05));
  [[0,-8,22,.9],[0,8,22,.9],[-11,0,.9,16],[11,0,.9,16]].forEach(function(q){B.box(q[0],q[1],.2,q[2],q[3],2.6,0,rd,.5);});
  [[-11,-8],[11,-8],[11,8],[-11,8],[0,-8],[-11,0]].forEach(function(q){B.box(q[0],q[1],.2,1.5,1.5,4.2,0,rd,.8);B.pyr(q[0],q[1],4.4,1.9,1.9,3.2,0,gr);});
  B.box(-3,-1,.2,1.6,1.6,10,0,cm,1);B.lathe(-3,-1,10.2,[[1.2,0],[1.2,.5],[.7,1.6],[0,2.6]],8,gd);
  [[2.5,1],[5,3],[1,3.5]].forEach(function(q){B.box(q[0],q[1],.2,2.2,2.2,3.4,0,cm,1);B.lathe(q[0],q[1],3.6,[[.5,0],[1.1,.9],[.8,1.9],[0,3.3]],8,gd);});
  B.box(6,-4.5,.2,10,3.6,3.2,0,cm,1.2);B.gable(6,-4.5,3.4,10,3.6,1.1,0,gr,cm);}
 else if(kind==='tv'){B.lathe(0,0,.2,[[.7,0],[.5,13],[.9,14],[2.3,16],[2.3,17.4],[.5,18.5],[.12,28]],8,B.k(0xcfd2d6,0));}
 else if(kind==='palace'){B.box(0,0,.2,16*sc_,4.4,3,0,k0,1.1);B.gable(0,0,3.2,16*sc_,4.4,1.3,0,B.k(0x5d7a68),k0);B.lathe(0,0,3.2,[[1.8,0],[1.8,.4],[1.3,1.8],[.4,2.8],[0,3.2]],10,B.k(0x5d8a6a,0));}
 else if(kind==='church'){B.box(0,0,.2,4,2,2,0,k0,1);B.gable(0,0,2.2,4,2,1,0,B.k(0x8f4a30),k0);B.box(-2.4,0,.2,1.3,1.3,5,0,k0,1);B.pyr(-2.4,0,5.2,1.3,1.3,2.4,0,B.k(0x5a6a5a));}
 else{var on_=kind==='onion',cols=on_?[0xd4af37,0x3a6ab0,0xb03a3a,0x3a8a4a,0xd4af37]:[0x5d8a6a];B.box(0,0,.2,7*sc_,7*sc_,3.4,0,k0,.9);
  [[0,0],[2.4,2.4],[-2.4,2.4],[2.4,-2.4],[-2.4,-2.4]].forEach(function(q,k){if(!on_&&k>0)return;var s=k?.7:1;B.lathe(q[0]*sc_,q[1]*sc_,3.6,on_?[[.5*s,0],[1.1*s,.9],[.8*s,1.9],[0,3.3]]:[[2.6,0],[2.6,.4],[1.9,1.9],[.7,3],[0,3.5]],10,B.k(cols[k%cols.length],0));});
  if(!on_)[[3,3],[-3,3],[3,-3],[-3,-3]].forEach(function(q){B.box(q[0],q[1],.2,1.2,1.2,6.5,0,k0,1);B.pyr(q[0],q[1],6.7,1.2,1.2,2.2,0,B.k(0x5a6a5a));});}
 if(tr>=2&&kind!=='tv'&&kind!=='eiffel')B.disc(0,0,6,.22,B.k(0xcfc6b2,.04),10);
 if(sty==='paris'&&sp.length){var ap=pol(sp[0],7),pc=Math.cos(sp[0]+1.5708)*1.8,ps=Math.sin(sp[0]+1.5708)*1.8,st0=B.k(0xd8cfb8,.04);B.box(ap[0]+pc,ap[1]+ps,.2,1.6,1.6,4.2,sp[0],st0,.5);B.box(ap[0]-pc,ap[1]-ps,.2,1.6,1.6,4.2,sp[0],st0,.5);B.box(ap[0],ap[1],4.4,1.8,5.2,1.2,sp[0],st0,.5);}
 var g=new T.Group();
 var gmatS=new T.Mesh(new T.CircleGeometry(Rr*2.62,56),gmat(e));gmatS.userData.own=1;gmatS.position.set(0,0,-0.06);gmatS.renderOrder=-2;g.add(gmatS);
 var baseS=new T.Mesh(new T.CircleGeometry(Rr*2.28,56),groundMat(Rr,e));
 baseS.userData.own=1;baseS.receiveShadow=true;baseS.position.set(0,0,0);g.add(baseS);
 var coreS=new T.Mesh(new T.CircleGeometry(Rr*1.62,48),asphaltMat(Rr,e));
 coreS.userData.own=1;coreS.receiveShadow=true;coreS.position.set(0,0,.008);g.add(coreS);
 g.add(B.mesh());if(Bt.p.length)g.add(Bt.mesh(tmat()));
 var CC=[0xdd3333,0x3399cc,0xeeeeee,0x333333,0xeeaa44,0x33aa55],nc=hh?(e===1?6:e===4?18:11):(hi?5:3),cars=[],cr;
 for(i=0;i<nc&&paths.length;i++){var ST_=_streetTypes(e);var _st=ST_[(i%ST_.length)];if(e!==1&&_st.indexOf('horseCarriage')===0)_st=ST_[0];cr=_street(e,_st,CC[i%6]);cr.u={s:(r()*2-1)*Rr*.9,v:(r()<.5?1:-1)*(3+r()*4),p:(r()*paths.length)|0,L:Rr*.9};
 var sh=new T.Mesh(new T.CircleGeometry(1.7,20),new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.32,depthWrite:false}));sh.position.set(0,0,.03);sh.renderOrder=1;cr.add(sh);g.add(cr);cars.push(cr);}
 g.userData.cars=cars;g.userData.paths=paths;g.userData.sty=sty;return g;}
function freeCity(g){sc.remove(g);g.traverse(function(o){if(o.userData&&o.userData.own&&o.geometry)o.geometry.dispose();});}
function mkPlane(e,kind,c){return planeModel(e,kind,c);}
function mkTrain(e,c){return trainModel(e,c,e===2?'streamliner':null);}
function mkUnit(k,c,e){return unitModel(k,c,e);}
function mkMis(kind){var g=new T.Group(),m;
 if(kind==='m'){m=cy(g,.7,7,0xeeeeee,0,0,0);m.rotation.y=Math.PI/2;m=new T.Mesh(new T.ConeGeometry(.7,2,8).rotateX(Math.PI/2),mat(0xcc3333));m.rotation.y=Math.PI/2;m.position.set(3.9,0,0);g.add(m);sp(g,1.1,0xff9922,-4.2,0,0);}
 else{bx(g,3,.5,.3,0x4a4f55,0,0,0);var a=bx(g,2.4,5,.2,0x4a4f55,-.6,2.2,0);a.rotation.z=.9;a=bx(g,2.4,5,.2,0x4a4f55,-.6,-2.2,0);a.rotation.z=-.9;sp(g,.5,0xff5522,-2,0,0);}
 return g;}
function mkQuad(){var g=new T.Group();bx(g,1.8,1.8,.6,0x2b2f36,0,0,0);var p=[[1.6,1.6],[-1.6,1.6],[1.6,-1.6],[-1.6,-1.6]];g.userData.rot=p.map(function(q){var r=cy(g,1,.12,0x888888,q[0],q[1],.5);return r;});g.userData.led=sp(g,.4,0xff2222,0,0,.2);return g;}

/* ---------- построение динамики ---------- */
function clear(a){a.forEach(function(o){sc.remove(o.g||o);if(o.s)sc.remove(o.s);if(o.t)sc.remove(o.t);});a.length=0;}
function warPts(){var W=[],p=window.G&&G.player&&cen(G.player),pc=p?col(G.player):0x3a9bb8;
 wars().slice(0,4).forEach(function(n){var q=cen(n);if(p&&q)W.push({n:n,p:p,q:q,f:[(p[0]+q[0])/2,(p[1]+q[1])/2],pc:pc,ec:col(n)});});
 (G.mapMarkers||[]).forEach(function(m){if(m&&(m.type==='unit'||m.type==='battle')){var mp=markerPoint(m);var c=mp?[mp.lat,mp.lng]:cen(m.target);if(c&&p)W.push({n:'m'+m.target,p:p,q:c,f:c,pc:pc,ec:/^#[0-9a-f]{6}$/i.test(m.color||'')?new T.Color(m.color).getHex():0xcc3333,count:mp?mp.count:0});}});
 try{var _plans=(window.G&&G.gov&&G.gov.plans)||[];_plans.forEach(function(pl){if(!pl||!pl.geo||!(pl.geo.axes&&pl.geo.axes.length))return;var f=armyPosition(0,pl);if(!f||!p)return;W.push({n:'pl'+(pl.id||''),p:p,q:[f.lat,f.lng],f:[f.lat,f.lng],pc:pc,ec:pl.color?new T.Color(pl.color).getHex():0xcc3333,count:0});});}catch(e){}
 W=W.concat(armyArms());return W.slice(0,12);}
function build(){var e=era();clear(PL);clear(TR);clear(WR);clear(DR);clear(ST);clear(FX);if(rails){sc.remove(rails);rails=null;}
 WP=warPts();var _fronts=WP.filter(function(W){return !W.garrison;}),w=_fronts.length>0,i,civ=e===1?2:e===2?5:e===3?4:10;
 var pc=[0x6b7a8f,0x8a6a4a,0xb03a3a,0x3a6aa0];
 for(i=0;i<civ&&cities.length;i++){var g=mkPlane(e,e===4?'c':'a',e===1?pc[i%4]:e===4?0xf2f2f2:[0x9aa6b3,0xcfd5da,0x8f9a6a][i%3]),p={g:g,k:1,a:null,b:null,t:Math.random(),v:R(1.6,2.6),c:1};pick(p);addP(p);}
 if(w){var n=e===1?4:e===2?6:e===3?10:8;for(i=0;i<n;i++){var W=_fronts[i%_fronts.length],mine=i%2===0,cc=mine?W.pc:W.ec,k=e===3&&i%3===0?'b':'f';
   var q={g:mkPlane(e,k,e===4?(mine?0x4a5058:0x3a3f46):cc),k:1,a:mine?W.p:W.q,b:mine?W.q:W.p,t:Math.random(),v:R(2.2,3.4),W:W,mine:mine};addP(q);}}
 RT=[];var by={};cities.forEach(function(c){(by[c.cn]=by[c.cn]||[]).push(c);});
 Object.keys(by).forEach(function(k){var Lc=by[k];if(Lc.length<2)return;var a=Lc.filter(function(c){return c.cap;})[0]||Lc[0],o=Lc.filter(function(c){return c!==a;}).map(function(c){return[c,Math.hypot(c.lat-a.lat,c.lng-a.lng)];}).sort(function(p,q){return p[1]-q[1];}).filter(function(p){return p[1]>.3&&p[1]<25;});
  if(!o.length)return;var m=mkRoute(a,o[0][0],hs(a.n+o[0][0].n));RT.push(m);
  [1,2].forEach(function(n){if(!o[n]||o[n][1]>18)return;var jp=m.pts[Math.floor(m.pts.length*(n===1?.4:.7))];RT.push(mkRoute(o[n][0],{lat:jp[0],lng:jp[1],n:'j'+n},hs(o[n][0].n)));});});
 var tot=0;RT.forEach(function(R){R.off=tot;tot+=R.pts.length-1;});
 RT.forEach(function(R){var cnt=R.len>5?2:1;for(var q=0;q<cnt;q++){var tg=mkTrain(e,ownCol(R.a));sc.add(tg);TR.push({g:tg,R:R,s:Math.random()*R.len,dir:q?-1:1,v:e===4?.05:.03});}});
 if(tot){var geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(new Float32Array(tot*6),3));rails=new T.LineSegments(geo,new T.LineBasicMaterial({color:0x2a2420}));rails.frustumCulled=false;sc.add(rails);}
 WP.forEach(function(W){var g=new T.Group(),r=rg(hs(W.n)),sd=W.garrison?[[W.pc,-1]]:[[W.pc,-1],[W.ec,1]],j;
  sd.forEach(function(s){for(j=0;j<9;j++){var k=j<5?'inf':e===1?(j<7?'cav':'art'):(e===4?(j<7?'tank':(j<8?'apc':'art')):(j<8?'tank':'art')),u=mkUnit(k,s[0],e);u.position.set(s[1]*(8+r()*9),(r()-.5)*22,0);u.rotation.z=s[1]>0?Math.PI:0;g.add(u);}});
  g.userData.fl=[];for(j=0;j<5;j++)g.userData.fl.push(sp(g,1.1,0xffaa33,(r()-.5)*16,(r()-.5)*20,2));
  sc.add(g);WR.push({g:g,W:W});
  if(e===4){for(j=0;j<2;j++){var q=mkQuad();sc.add(q);DR.push({g:q,W:W,ph:r()*6.28,w:R(.5,.9)});}}});}
function addP(p){var s=new T.Mesh(UB,new T.MeshBasicMaterial({color:0,transparent:true,opacity:.25}));s.scale.set(8,5,.1);p.s=s;sc.add(s);sc.add(p.g);PL.push(p);}
function pick(p){var c=cities[(Math.random()*cities.length)|0],d=cities[(Math.random()*cities.length)|0];p.a=[c.lat,c.lng];p.b=[d.lat,d.lng];}

/* ---------- кадр ---------- */
function pt(la,ln){var p=M.latLngToContainerPoint([la,ln]);return[p.x,-p.y/COS];}
function put(o,la,ln,k,z){var q=pt(la,ln);o.position.set(q[0],q[1],z||0);o.scale.setScalar(k);return q;}
function strike(kind){var fl=WP.filter(function(W){return !W.garrison;});var W=fl[(Math.random()*fl.length)|0];if(!W)return;var mine=Math.random()<.4,from=mine?W.p:W.q,to=mine?W.q:W.p,tg=cities.filter(function(c){return Math.hypot(c.lat-to[0],c.lng-to[1])<7;}),c=tg[(Math.random()*tg.length)|0],g=mkMis(kind);
 sc.add(g);var tl=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:kind==='m'?0xffcc88:0xaaaaaa,transparent:true,opacity:.8}));tl.frustumCulled=false;sc.add(tl);
 ST.push({g:g,t:tl,a:[from[0]+R(-.5,.5),from[1]+R(-.5,.5)],b:c?[c.lat,c.lng]:[to[0]+R(-1,1),to[1]+R(-1,1)],u:0,dur:kind==='m'?6:11,H:kind==='m'?60:18,tr:[],kind:kind});}
function boom(la,ln){var m=new T.Mesh(US,new T.MeshBasicMaterial({color:0xff8822,transparent:true,opacity:.95}));sc.add(m);FX.push({g:m,la:la,ln:ln,u:0});}
function bad(e){console.error('[3D]',e);if(bd_)bd_.textContent='3D ошибка: '+(e&&e.message||e);bd_&&(bd_.style.color='#ff8080');}
function frame(ts){raf=requestAnimationFrame(frame);try{draw(ts);}catch(e){bad(e);}}
function draw(ts){var dt=Math.min(.1,(ts-t0)/1000||0);t0=ts;if(!M||!window.G||!G.player)return;
 var ct=M.getContainer(),w=ct.clientWidth,h=ct.clientHeight;if(w!==cw||h!==ch){cw=w;ch=h;rd.setSize(w,h);cam.left=-w/2;cam.right=w/2;cam.top=h/2;cam.bottom=-h/2;var Yc=-h/(2*COS);cam.position.set(w/2,Yc-D*SIN,D*COS);cam.lookAt(w/2,Yc,0);cam.updateProjectionMatrix();
  var dl2=sc.children.filter(function(o){return o.isDirectionalLight;})[0];if(dl2){dl2.position.set(w/2-D*.5,Yc-D*.45,D*.85);dl2.target.position.set(w/2,Yc,0);dl2.target.updateMatrixWorld();var sc2=dl2.shadow.camera;sc2.left=-w*.6;sc2.right=w*.6;sc2.top=h*.6;sc2.bottom=-h*.6;sc2.near=1;sc2.far=D*2.3;sc2.updateProjectionMatrix();}}
 var z=M.getZoom(),mp=156543.03*Math.cos(M.getCenter().lat*Math.PI/180)/Math.pow(2,z),k=250/mp,kv=Math.min(2.4,Math.max(.8,k*3)),kw=Math.min(4,Math.max(1.3,k*3.5)),e=era(),bd=M.getBounds().pad(.25),tt=ts/1000,bb=3,lod=z<9?0:z<11?1:2,i;
 /* города и машины */
 for(i=0;i<cities.length;i++){var c=cities[i],on=z>=7&&bd.contains([c.lat,c.lng]),g=C[c.n];
  if(!on){if(g)g.visible=false;continue;}
  if(!g||g.userData.era!==e||g.userData.lod!==lod){if(bb<=0){if(!g)continue;}else{bb--;if(g)freeCity(g);g=C[c.n]=mkCity(c,e,lod);g.userData.era=e;g.userData.t=G.turn;g.userData.lod=lod;sc.add(g);}}
  g.visible=true;put(g,c.lat,c.lng,k,0);var cs=g.userData.cars,ph=g.userData.paths;for(var j=0;j<cs.length;j++){var q=cs[j],u=q.u;q.visible=z>=7;if(!q.visible)continue;u.s+=u.v*dt;if(u.s>u.L)u.s=-u.L;if(u.s<-u.L)u.s=u.L;
  var pa=ph[u.p],A=pa[0],o=pa[1];q.position.set(Math.cos(A)*u.s-Math.sin(A)*o,Math.sin(A)*u.s+Math.cos(A)*o,.25);q.rotation.z=A+(u.v<0?3.1416:0);q.scale.setScalar(Math.min(20,Math.max(5,k*6))/k);if(q.userData.wh)for(var w0=0;w0<q.userData.wh.length;w0++)q.userData.wh[w0].rotation.y+=u.v*dt/.22;}}
 /* поезда */
 var arr=rails&&rails.geometry.attributes.position.array,bd2=M.getBounds();
 RT.forEach(function(R){var on=z>=7&&!(R.bb[2]<bd2.getSouth()||R.bb[0]>bd2.getNorth()||R.bb[3]<bd2.getWest()||R.bb[1]>bd2.getEast()),n=R.pts.length-1,o=R.off*6,q;R.on=on;
  if(!on){if(arr)arr.fill(0,o,o+n*6);return;}R.sp=R.pts.map(function(p){return pt(p[0],p[1]);});
  if(arr)for(q=0;q<n;q++){var A=R.sp[q],B2=R.sp[q+1],u=o+q*6;arr[u]=A[0];arr[u+1]=A[1];arr[u+2]=.3;arr[u+3]=B2[0];arr[u+4]=B2[1];arr[u+5]=.3;}});
 TR.forEach(function(r){var R=r.R;r.g.visible=!!R.on;if(!R.on)return;r.s+=r.dir*r.v*dt;if(r.s>R.len){r.s=R.len;r.dir=-1;}if(r.s<0){r.s=0;r.dir=1;}
  var cu=R.cum,ix=1;while(ix<cu.length-1&&cu[ix]<r.s)ix++;var f=(r.s-cu[ix-1])/((cu[ix]-cu[ix-1])||1),A=R.sp[ix-1],B2=R.sp[ix];
  r.g.position.set(A[0]+(B2[0]-A[0])*f,A[1]+(B2[1]-A[1])*f,.3);r.g.scale.setScalar(kv*1.3);r.g.rotation.z=Math.atan2(B2[1]-A[1],B2[0]-A[0])+(r.dir<0?Math.PI:0);if(r.g.userData.wh)for(var w1=0;w1<r.g.userData.wh.length;w1++)r.g.userData.wh[w1].rotation.y+=r.dir*dt*5;});
 if(rails){rails.visible=z>=7;rails.geometry.attributes.position.needsUpdate=true;}
 /* самолёты */
 PL.forEach(function(p){var vis=z>=7;p.g.visible=p.s.visible=vis;if(!vis)return;var L=Math.hypot(p.b[0]-p.a[0],p.b[1]-p.a[1])||1;p.t+=p.v*dt/L;
  if(p.t>=1){p.t=0;if(p.W){var t=p.a;p.a=p.b;p.b=t;}else{p.a=p.b;var d=cities[(Math.random()*cities.length)|0];p.b=[d.lat,d.lng];}}
  var f=function(t){return[p.a[0]+(p.b[0]-p.a[0])*t,p.a[1]+(p.b[1]-p.a[1])*t];},P=f(p.t),P2=f(Math.min(1,p.t+.02)),A=pt(P[0],P[1]),B=pt(P2[0],P2[1]),al=(8+16*Math.sin(Math.PI*p.t))*kv*p.k;
  p.g.position.set(A[0],A[1],al);p.g.scale.setScalar(kv*p.k);p.g.rotation.z=Math.atan2(B[1]-A[1],B[0]-A[0]);p.s.position.set(A[0],A[1],.2);p.s.scale.set(8*kv*p.k,5*kv*p.k,.1);p.s.rotation.z=p.g.rotation.z;if(p.g.userData.pr)p.g.userData.pr.rotation.x+=dt*18;});
 /* армии */
 WR.forEach(function(r){var on=z>=7;r.g.visible=on;if(!on)return;put(r.g,r.W.f[0],r.W.f[1],kw,0);var _fl=Array.isArray(r.g.userData.fl)?r.g.userData.fl:[];_fl.forEach(function(m){m.visible=Math.random()<.07;});});
 /* дроны и ракеты (современность, только война) */
 DR.forEach(function(d){var on=z>=7;d.g.visible=on;if(!on)return;var la=d.W.f[0]+.9*Math.sin(tt*d.w+d.ph),ln=d.W.f[1]+1.4*Math.cos(tt*d.w+d.ph);put(d.g,la,ln,kv*1.6,16*kv);var _rot=Array.isArray(d.g.userData.rot)?d.g.userData.rot:[];_rot.forEach(function(r){r.rotation.z=tt*30;});if(d.g.userData.led)d.g.userData.led.visible=Math.floor(tt*2)%2===0;});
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
 rd.outputEncoding=T.sRGBEncoding;rd.toneMapping=T.ACESFilmicToneMapping;rd.toneMappingExposure=1.22;
 rd.shadowMap.enabled=true;rd.shadowMap.type=T.PCFSoftShadowMap;
 sc=new T.Scene();cam=new T.OrthographicCamera(-1,1,1,-1,1,9000);
 sc.add(new T.HemisphereLight(0xd5e3f5,0x565046,0.95));
 var dl=new T.DirectionalLight(0xffead0,1.35);dl.castShadow=true;dl.shadow.mapSize.set(2048,2048);dl.shadow.bias=-0.0002;dl.shadow.normalBias=.04;dl.shadow.intensity=0.62;sc.add(dl);sc.add(dl.target);
 var fill=new T.DirectionalLight(0xaec6e0,0.42);fill.position.set(-8200,-4200,6800);sc.add(fill);
 var rim=new T.DirectionalLight(0xffd9a0,0.34);rim.position.set(5400,4600,4200);sc.add(rim);
 m.on('zoomstart',function(){cv.style.display='none';});m.on('zoomend',chk);if(!cities.length)load();}
function chk(){if(!M||!cv)return;var on=M.getZoom()>=7&&window.G&&G.player;cv.style.display=on?'block':'none';if(on&&!raf){t0=performance.now();raf=requestAnimationFrame(frame);}if(!on&&raf){cancelAnimationFrame(raf);raf=0;}}
setInterval(function(){try{var m=window.map;if(!m||!window.L||!window.G||!G.player){if(M)detach();return;}
 if(m!==M){if(M)detach();attach(m);}chk();if(bd_&&bd_.style.color!=='rgb(255, 128, 128)')bd_.textContent='3D: зум '+M.getZoom()+(M.getZoom()<7?' (приблизьте до 7)':' · городов '+cities.length);
 var _ac=0,_ap='';try{var _gx=(window.G&&G.armyx)||null;if(_gx&&_gx.u){_gx.u.forEach(function(u){if(!u||u.l!==4)return;_ac++;var _op=(_gx.op||[]).find(function(o){if(!o)return false;var _ids=o.as&&o.as.length?o.as:[o.a];return _ids.indexOf(u.id)>=0;});var h=_gx.hold&&_gx.hold[u.id]&&_gx.hold[u.id].ll;_ap+='|'+(_op?('op:'+(_op.p||0).toFixed(2)):(h&&isFinite(h[0])&&isFinite(h[1])?(h[0].toFixed(2)+','+h[1].toFixed(2)):'home'));});}}catch(e){}
 var s=era()+'|'+G.player+'|'+wars().join(',')+'|'+(G.mapMarkers||[]).filter(function(x){return x&&(x.type==='unit'||x.type==='battle');}).length+'|'+_ac+':'+_ap;
 if(s!==sig&&cities.length){sig=s;build();}}catch(e){bad(e);}},700);
window.VESTARA3D={_mk:mkCity,_route:mkRoute,_sty:styleOf,rebuild:function(){sig='';},_unit:function(k,c,e){return unitModel(k,c,e);},_plane:function(e,kind,c){return planeModel(e,kind,c);},_formation:function(pc,e,count,meta){return _formation(pc,e,count,meta);},_unitMarker:function(m,e){return _unitMarker(m,e);},_battleGroup:function(m,e){return _battleGroup(m,e);},_streetTypes:function(era){return _streetTypes(era);},_street:function(era,type,c){return _street(era,type,c);},_train:function(era,c,variant){return trainModel(era,c,variant);},markerPoint:function(m){return markerPoint(m);},armyPosition:function(i,a){return armyPosition(i,a);},_armies:function(){return armyArms();},_warPts:function(){return warPts();}};
})();
