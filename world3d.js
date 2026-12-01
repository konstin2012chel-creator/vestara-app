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
var ROOF=new T.ConeGeometry(.75,1,4).rotateX(Math.PI/2).rotateZ(Math.PI/4);
function mkCity(c,e){var g=new T.Group(),r=rg(hs(c.n)),cap=c.cap,Rr=cap?20:12,step=6,n=Math.ceil(Rr*1.1/step),oc=ownCol(c),ang=r()*1.5708,ca=Math.cos(ang),sa=Math.sin(ang),i,j,m;
 m=new T.Mesh(UC,gmat(e));m.scale.set(Rr*2.7,Rr*2.7,.2);m.rotation.z=ang;m.position.z=.1;g.add(m);
 var W=e===1?[0xcdb590,0xb8a07a,0xd8c9a8,0xa08468]:e===4?[0x8fb0c8,0x6f8ea8,0xa9c4d6,0xb7c0c8]:[0xb9ad98,0xa59a86,0xc7bba3,0x9a8f7c],RC=e===1?[0x8a4b3a,0x7a5a48,0x5d4a40]:[0x7a5a4a,0x6e6258,0x5d5d63];
 for(i=-n;i<=n;i++)for(j=-n;j<=n;j++){var x0=i*step,y0=j*step,d=Math.hypot(x0,y0)/(Rr*1.05);if(d>1||r()<.1+d*d*.4)continue;
  var w=3+r()*2,h=e===4?2.5+Math.pow(1-d,2)*(cap?26:16)*r()+r()*2:1.6+(1-d)*r()*(e===1?3:4.5)+r(),x=x0*ca-y0*sa,y=x0*sa+y0*ca,b=bx(g,w,w,h,0xffffff,x,y,.2);
  b.rotation.z=ang;b.material=wmat(e,W[(r()*W.length)|0],Math.min(4,(h/4)|0));
  if(e===4){if(r()<.5){var t=bx(g,w*.5,w*.5,1.2,0x70767d,x,y,.2+h);t.rotation.z=ang;}}
  else{var rf=new T.Mesh(ROOF,mat(RC[(r()*RC.length)|0]));rf.scale.set(w*1.04,w*1.04,1.3);rf.position.set(x,y,.2+h+.65);rf.rotation.z=ang;g.add(rf);}}
 if(cap){if(e===4){cy(g,1,40,0xd9dde3,0,0,.2);sp(g,1.2,0xff4040,0,0,41);}else{cy(g,1.6,12,0xe8dcc0,0,0,.2);var sp2=new T.Mesh(new T.ConeGeometry(2,6,8).rotateX(Math.PI/2),mat(0x6a7a5a));sp2.position.set(0,0,15);g.add(sp2);}
  cy(g,.15,9,0xdddddd,3,3,.2);bx(g,2.4,.1,1.4,oc,4.2,3,8);}
 var CC=[0xdd3333,0x3399cc,0xeeeeee,0x333333,0xeeaa44,0x33aa55],nc=e===1?3:e===4?10:6,cars=[];
 for(i=0;i<nc;i++){var cr=new T.Group();bx(cr,2.2,1.1,.9,e===1?0x2a2a2a:CC[i%6],0,0,0);cr.u={s:(r()*2-1)*Rr,v:(r()<.5?1:-1)*(2+r()*3),ln:((r()*2*n|0)-n+.5)*step,ax:r()<.5?1:0,L:Rr*.95};g.add(cr);cars.push(cr);}
 g.userData.cars=cars;g.userData.ca=ca;g.userData.sa=sa;g.userData.ang=ang;return g;}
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
 var z=M.getZoom(),mp=156543.03*Math.cos(M.getCenter().lat*Math.PI/180)/Math.pow(2,z),k=500/mp,kv=Math.min(2.4,Math.max(.8,k*3)),kw=Math.min(4,Math.max(1.3,k*3.5)),e=era(),bd=M.getBounds().pad(.25),tt=ts/1000,i;
 /* города и машины */
 for(i=0;i<cities.length;i++){var c=cities[i],on=z>=7&&bd.contains([c.lat,c.lng]),g=C[c.n];
  if(!on){if(g)g.visible=false;continue;}
  if(!g||g.userData.era!==e||g.userData.t!==G.turn){if(g)sc.remove(g);g=C[c.n]=mkCity(c,e);g.userData.era=e;g.userData.t=G.turn;sc.add(g);}
  g.visible=true;put(g,c.lat,c.lng,k,0);var cs=g.userData.cars,cg=g.userData;for(var j=0;j<cs.length;j++){var q=cs[j],u=q.u;q.visible=z>=9;if(!q.visible)continue;u.s+=u.v*dt;if(u.s>u.L)u.s=-u.L;if(u.s<-u.L)u.s=u.L;
  var lx=u.ax?u.ln:u.s,ly=u.ax?u.s:u.ln;q.position.set(lx*cg.ca-ly*cg.sa,lx*cg.sa+ly*cg.ca,.2);q.rotation.z=cg.ang+(u.ax?1.5708:0)+(u.v<0?3.1416:0);q.scale.setScalar(Math.min(8,Math.max(.8,k*.6))/k);}}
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
 sc=new T.Scene();cam=new T.OrthographicCamera(-1,1,1,-1,1,9000);sc.add(new T.HemisphereLight(0xdfe8ff,0x4a4a40,.95));var dl=new T.DirectionalLight(0xfff2d8,.7);dl.position.set(-.4,-.6,1);sc.add(dl);
 m.on('zoomstart',function(){cv.style.display='none';});m.on('zoomend',chk);if(!cities.length)load();}
function chk(){if(!M||!cv)return;var on=M.getZoom()>=7&&window.G&&G.player;cv.style.display=on?'block':'none';if(on&&!raf){t0=performance.now();raf=requestAnimationFrame(frame);}if(!on&&raf){cancelAnimationFrame(raf);raf=0;}}
setInterval(function(){try{var m=window.map;if(!m||!window.L||!window.G||!G.player){if(M)detach();return;}
 if(m!==M){if(M)detach();attach(m);}chk();if(bd_&&bd_.style.color!=='rgb(255, 128, 128)')bd_.textContent='3D: зум '+M.getZoom()+(M.getZoom()<7?' (приблизьте до 7)':' · городов '+cities.length);
 var s=era()+'|'+G.player+'|'+wars().join(',')+'|'+(G.mapMarkers||[]).filter(function(x){return x&&(x.type==='unit'||x.type==='battle');}).length;
 if(s!==sig&&cities.length){sig=s;build();}}catch(e){bad(e);}},700);
window.VESTARA3D={rebuild:function(){sig='';}};
})();
