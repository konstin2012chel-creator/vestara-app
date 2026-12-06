/* VESTARA — 3D-мир на карте: города, машины, поезда, самолёты, армии, а в современности дроны и ракеты.
   Всё появляется при приближении карты. Нужен three.min.js (лежит рядом). Подключается после army.js. */
(function(){'use strict';
var T=window.THREE;if(!T){console.warn('[3D] three.js не загружен');return;}
var TL=.62,COS=Math.cos(TL),SIN=Math.sin(TL),D=3000;
var RT=[],bd_,M=null,cv,rd,sc,cam,raf=0,t0=0,cw=0,ch=0,sig='',ownC={},ownT=-1,cities=[],C={},PL=[],TR=[],WR=[],AR=[],DR=[],ST=[],FX=[],WP=[],spT=0,rails;
var UB=new T.BoxGeometry(1,1,1),UC=new T.CylinderGeometry(.5,.5,1,10).rotateX(Math.PI/2),US=new T.SphereGeometry(.5,8,6),MT={},RG={};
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
 mesh:function(mt){var g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(this.p),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array(this.c),3));g.setAttribute('uv',new T.BufferAttribute(new Float32Array(this.u),2));g.computeVertexNormals();var m=new T.Mesh(g,mt||cmat());m.userData.own=1;return m;}};
var MEGA={'Москва':1,'Лондон':1,'Париж':1,'Берлин':1,'Нью-Йорк':1,'Токио':1,'Пекин':1,'Шанхай':1,'Стамбул':1,'Санкт-Петербург':1,'Каир':1,'Мехико':1,'Сан-Паулу':1,'Мумбаи':1,'Дели':1,'Чикаго':1,'Вена':1,'Лос-Анджелес':1,'Буэнос-Айрес':1,'Калькутта':1};
function tier(c){return MEGA[c.n]?3:c.cap?2:(hs(c.n)%3?1:0);}
var PW={1:[0xd8c8a8,0xc9b48c,0xb8a58a,0xcdb59a,0xa89478,0x9a5b45],2:[0xd2c6ae,0xc2b69e,0xb4aa96,0xcdbfa4,0xa39a88,0x95604c],3:[0xb8b4aa,0xa6a095,0xc2b9a5,0x9aa0a0,0xaaa59a],4:[0xc9ced3,0xaab2ba,0xd5cfc4,0xb8b0a3,0xbcc4cc]},
 PR={1:[0xa5532f,0x8f4a30,0x6c5a52,0x7a7a80],2:[0x9a5033,0x7d4a38,0x6c6a6a],3:[0x6e6a66,0x8a8580,0x5c5a58],4:[0x6e6a66,0x8a8580,0x5c5a58]},GL=[0x7f98ab,0x8fb0c8,0x6f8ea8,0x9bb0c0];
function pk(a,r){return a[(r()*a.length)|0];}
GB.prototype.mans=function(x,y,z,w,d,h,a,k,ins){var s=Math.sin(a),co=Math.cos(a),hw=w/2,hd=d/2,iw=hw-ins,id=hd-ins,i,j;function P(lx,ly,lz){return[x+lx*co-ly*s,y+lx*s+ly*co,z+lz];}
 var o=[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]],n=[[-iw,-id],[iw,-id],[iw,id],[-iw,id]];for(i=0;i<4;i++){j=(i+1)%4;this.q(P(o[i][0],o[i][1],0),P(o[j][0],o[j][1],0),P(n[j][0],n[j][1],h),P(n[i][0],n[i][1],h),k);}
 this.q(P(n[0][0],n[0][1],h),P(n[1][0],n[1][1],h),P(n[2][0],n[2][1],h),P(n[3][0],n[3][1],h),k);};
var TM;function tmat(){return TM||(TM=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:(function(){var t=tex(function(x,w,h){x.fillStyle='#e6dcc4';x.fillRect(0,0,w,h);x.fillStyle='#4a3626';x.fillRect(0,0,w,5);x.fillRect(0,h-5,w,5);x.fillRect(0,0,5,h);x.fillRect(w-5,0,5,h);x.fillRect(0,h/2-2,w,4);x.fillRect(w/2-2,0,4,h);x.fillStyle='#5a6a7a';x.fillRect(12,10,16,14);x.fillRect(36,10,16,14);x.fillRect(12,36,16,14);x.fillRect(36,36,16,14);},64,64);t.wrapS=t.wrapT=T.RepeatWrapping;return t;})()}));}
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
  if(t===4&&hi)B.box(x,y,.18,w+1,d+1,.05,a,B.k(0x86a063,.1),0);
  if(hh){for(k=1;k<fl&&fl>=3&&t!==15;k+=2)B.box(x+(d/2+.12)*si,y-(d/2+.12)*co,.2+k*FL,w*.55,.28,.07,a,B.k(0xcfc9ba,.04),0);
   if(e<=3&&(r()<.6||t===15))B.box(x+lw*.25*ca2,y+lw*.25*sa2,z+sw*.2,.35,.35,.9,0,B.k(0x7a3b2c),0);}}
 function perim(b,core,d){var al=b.a,co=Math.cos(al),si=Math.sin(al),f0=fls(core,d),ter=sty==='london',cont=sty==='paris'||sty==='berlin',bdp=Math.min(cont?2.5:2.2,b.d*(cont?.48:.44)),s,xx,lx,ly,w,px,py,fl,tp,nw=sty==='medi'?.9+r()*1.1:1.3+r()*1.3;
  B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,al,B.k(SW,.05),0);
  if(f0>=9||(e===4&&core&&tr>=2&&f0>=8)){tower(b.x,b.y,b.w*.75,b.d*.75,al,f0);return;}
  B.box(b.x,b.y,.27,b.w-.1,b.d-bdp*2,.02,al,B.k(ter||r()<.5?0x7d8a60:0x8d887a,.1),0);
  for(s=-1;s<=1;s+=2){ly=s*(b.d/2-bdp/2);xx=-b.w/2;tp=ter?21:sty==='paris'?14:sty==='berlin'?20:pt();OV=(tp===15||tp===19||tp===21||(tp===14&&sty==='paris'))?[B.k(pk(W,r),.06),B.k(pk(RF,r),.04)]:null;fl=Math.max(2,f0);
   while(xx<b.w/2-.7){w=Math.min(ter?1.05:sty==='medi'?.9+r()*1.1:(cont?1.6+r()*.6:(tp===15?1.15:1.3+r()*1.3)),b.w/2-xx);lx=xx+w/2;px=b.x+lx*co-ly*si;py=b.y+lx*si+ly*co;bld(OV||sty==='berlin'?tp:pt(),px,py,w-(ter?.02:.08),bdp,al+(s>0?Math.PI:0),Math.max(2,fl+(OV?0:(r()<.25?1:0)-(r()<.2?1:0))));xx+=w;}OV=null;}
  if(b.d>3.8&&b.w>3.2&&!ter)for(s=-1;s<=1;s+=2){lx=s*(b.w/2-bdp/2);xx=-b.d/2+bdp;while(xx<b.d/2-bdp-.7){w=Math.min(cont?1.7:nw,b.d/2-bdp-xx);ly=xx+w/2;px=b.x+lx*co-ly*si;py=b.y+lx*si+ly*co;bld(cont?(sty==='paris'?14:20):pt(),px,py,w-.08,bdp,al+s*1.5708,Math.max(2,f0));xx+=w;}}
  if(hh&&cont&&b.w>3.6&&b.d>3.6)bld(7,b.x,b.y,b.w*.3,b.d*.22,al,3);
  if(hh&&b.d>3.4)for(s=0;s<(ter?3:2);s++)B.lathe(b.x+(r()-.5)*b.w*.6*co,b.y+(r()-.5)*b.w*.6*si,.3,[[.5,0],[.35,.9],[0,2]],5,B.k(0x3f6e34,.3));}
 function micro(b,core,d){var al=b.a,co=Math.cos(al),si=Math.sin(al),s,k;B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,al,B.k(SW,.05),0);B.box(b.x,b.y,.27,b.w-.2,b.d-.2,.02,al,B.k(0x7d8a60,.1),0);
  if(core&&e>=3&&r()<.5){tower(b.x,b.y,b.w*.45,b.d*.45,al,12+(r()*6|0));return;}
  for(s=-1;s<=1;s++){var ly=s*b.d*.3;for(k=0;k<(hi?2:1);k++){var lx=(k-.5)*b.w*.5;bld(r()<.5?7:19,b.x+lx*co-ly*si,b.y+lx*si+ly*co,b.w*.38,1.7,al,5+(r()*4|0));}}
  if(hi)B.box(b.x+b.w*.3*co,b.y+b.w*.3*si,.28,2.4,1.8,1,al,B.k(0xd0c8b0),1);if(hh)for(k=0;k<6;k++)B.lathe(b.x+(r()-.5)*b.w*.8*co,b.y+(r()-.5)*b.w*.8*si,.3,[[.5,0],[.35,.9],[0,2]],5,B.k(0x3f6e34,.3));}
 function subur(b,d){var al=b.a,co=Math.cos(al),si=Math.sin(al);if(r()<(d-.8)*1.5)return;B.box(b.x,b.y,.2,b.w+.4,b.d+.4,.04,al,B.k(0x86a063,.12),0);
  var rn=hi&&b.d>3.4?2:1,s,xx,w,ly,lx;for(s=0;s<rn;s++){ly=rn===2?(s?1:-1)*b.d*.27:0;xx=-b.w/2+.6;while(xx<b.w/2-.6){w=1.2+r()*.7;if(r()<.85){lx=xx+w/2;bld(r()<.8?0:4,b.x+lx*co-ly*si,b.y+lx*si+ly*co,w,1.2+r()*.5,al,2+(r()<.25?1:0));}
   if(hh&&r()<.5)B.lathe(b.x+(xx+w+.3)*co-ly*si,b.y+(xx+w+.3)*si+ly*co,.24,[[.5,0],[.35,.9],[0,2]],5,B.k(0x3f6e34,.3));xx+=w+.5+r()*.5;}}}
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
  if(!hi){B.box(b.x,b.y,.2,b.w+.5,b.d+.5,.07,b.a,B.k(SW,.05),0);bld(pt(),b.x,b.y,b.w,b.d*.85,b.a,fls(core,d)+1);}else perim(b,core,d);});
 if(sty==='moscow'&&e===3)for(i=0;i<4;i++){var qa=pol(i*TP/4+.4,Rr*.5);tower(qa[0],qa[1],3.2,3.2,0,22);}
 if(sty==='moscow'&&e===4){var cb=pol(as+Math.PI,Rr*.55);for(i=0;i<9;i++)tower(cb[0]+(r()-.5)*9,cb[1]+(r()-.5)*9,2+r()*1.3,2+r()*1.3,r()*3,24+(r()*22|0));}
 for(i=0;i<Rr*1.3;i++){var fa=r()*TP,fd=Rr*(1.1+r()*.8),fx=Math.cos(fa)*fd,fy=Math.sin(fa)*fd,fq=r();if(dRail(fx,fy)<3)continue;
  if(fq<.3){bld(0,fx,fy,1.8,1.3,fa,2);B.box(fx+2,fy,.2,2.4,1.6,1.2,fa,B.k(0x8a6a4a),.6);B.gable(fx+2,fy,1.4,2.4,1.6,.8,fa,B.k(0x6a4a3a),B.k(0x8a6a4a));if(hi)B.disc(fx,fy,2.4,.14,B.k(0x9c8f6a,.1),8);}
  else if(hi&&fq<.75)B.box(fx,fy,.1,4+r()*6,3+r()*4,.04,fa,B.k(pk([0xb9a86a,0x8aa05a,0x9c8f5a,0xa8b070],r),.1),0);
  else if(hh)B.lathe(fx,fy,.1,[[.6,0],[.4,1.2],[0,2.6]],5,B.k(0x3f6e34,.3));}
 /* --- улицы, рельсы, вокзал, депо, сортировочная --- */
 if(hi){var zr=sty==='berlin'&&e<=3?1.3:0;function avn(A,o,wd,t0,t1,st){var cA=Math.cos(A),sA=Math.sin(A),t,sd;for(t=t0;t<=t1;t+=st)for(sd=-1;sd<=1;sd+=2){var oo=o+sd*(wd/2+.5);B.lathe(cA*t-sA*oo,sA*t+cA*oo,.2,[[.55,0],[.4,1.1],[0,2.3]],5,B.k(0x3f6e34,.3));}}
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
 var g=new T.Group();g.add(B.mesh());if(Bt.p.length)g.add(Bt.mesh(tmat()));
 /* Городской транспорт: отдельные исторические кузова, а не одинаковые коробки. */
 var CC=[0x202020,0x26313b,0x6a2f28,0x5c6847,0xb7b2a1,0x3e5368],types=streetTypes(e),nc=hh?(e===1?5:e===2?9:e===3?7:18):0,cars=[],cr;
 for(i=0;i<nc&&paths.length;i++){cr=mkStreetVehicle(e,types[i%types.length],CC[i%CC.length]);cr.u={s:(r()*2-1)*Rr*.9,v:(r()<.5?1:-1)*(3+r()*4),p:(r()*paths.length)|0,L:Rr*.9};g.add(cr);cars.push(cr);}
 g.userData.cars=cars;g.userData.paths=paths;g.userData.sty=sty;g.userData.era=e;return g;}
function freeCity(g){sc.remove(g);g.traverse(function(o){if(o.userData&&o.userData.own&&o.geometry)o.geometry.dispose();});}
function mkPlane(e,kind,c){
 var g=new T.Group(),bomber=kind==='b',body=e===1?0x6a6048:e===2?0x72735e:e===3?0x59644d:0x46534d,metal=0x343b3c;
 /* цельный фюзеляж с округлым носом */
 ell(g,bomber?8.8:6.7,.78,.82,body,0,0,.78);ell(g,1.45,.72,.72,body,bomber?4.1:3.1,0,.77);
 bx(g,bomber?6.6:5.2,.12,.12,metal,-.2,0,.56);
 /* крыло: у ранних самолётов — биплан, у поздних — единый силуэт */
 if(e===1){
  bx(g,2.1,10.8,.22,0xc7b68e,.0,0,.98);bx(g,2.0,10.4,.20,0xc7b68e,-.05,0,1.86);
  [-1,1].forEach(function(y){rod(g,[.15,y*4.25,1.02],[.10,y*4.1,1.82],.045,.045,0x514b3d);rod(g,[-1.2,y*4.2,1.02],[-1.15,y*4.1,1.82],.04,.04,0x514b3d);});
  bx(g,1.2,4.0,.17,body,-3.0,0,.84);bx(g,.42,.18,1.35,body,-3.2,0,1.0);
  /* вращающиеся лопасти остаются на носу */
  rod(g,[4.9,0,.76],[5.35,0,.76],.055,.055,metal);bx(g,.12,2.1,.09,0x2d3030,5.32,0,.76);
 }else{
  var wing=bx(g,bomber?3.1:2.55,bomber?12.4:10.1,.20,body,-.15,0,.58);wing.rotation.z=bomber?0:.05;
  var tail=bx(g,1.65,4.1,.17,body,-3.45,0,.83);tail.rotation.z=.02;
  bx(g,.48,.18,1.9,body,-3.48,0,1.1);
  ell(g,2.0,.42,.30,metal,bomber?-.9:-.6,-.0,1.09);
  if(e===4){
   /* реактивное сопло и swept wings */
   var w1=bx(g,2.5,7.8,.18,body,-.15,0,.53);w1.rotation.z=.16;
   bx(g,.42,.52,.52,0x252c2e,-3.0,0,.76);
   [-1,1].forEach(function(y){ell(g,.76,.35,.30,0x303738,-1.7,y*1.35,.48);});
  }else if(bomber){[-1,1].forEach(function(y){ell(g,.78,.38,.42,metal,-.4,y*2.35,.68);ell(g,.78,.38,.42,metal,-2.1,y*2.35,.68);});}
  if(e===2||e===3){
   /* винт у поршневого истребителя */
   rod(g,[3.75,0,.76],[4.3,0,.76],.06,.06,metal);bx(g,.12,2.0,.08,0x242829,4.28,0,.76);
  }
 }
 /* кабина, бортовые опознавательные кольца и законцовки */
 ell(g,1.35,.48,.30,e===4?0x26373e:0x263640,.9,0,1.21);
 [-1,1].forEach(function(y){
  bx(g,.72,.16,.12,c,1.1,y*(e===1?5.0:e===4?4.0:4.7),.68);
  ell(g,.20,.16,.16,0xd7d8d1,bomber?-2.8:-1.9,y*4.2,.62);
 });
 g.userData.kind='plane';return g;
}
function mkTrain(e,c,variant){
 var g=new T.Group(),i;
 if(e===2&&variant==='streamliner'){
  /* Редкий для 1936 года обтекаемый дизель-поезд: ранний алюминиевый состав в духе довоенных streamliner. */
  for(i=0;i<3;i++){var stream=mk1930sStreamlinerCar(c,i);stream.position.x=5-i*8.15;g.add(stream);}
  g.userData.kind='1930s-diesel-streamliner';g.userData.era=e;return g;
 }
 if(e===4){
  /* Современная электричка/скоростной состав: кабины, сплошное остекление, двери, тележки и оборудование на крыше. */
  for(i=0;i<5;i++){
   var car=mkModernRailCar(c,i===0||i===4,i);
   car.position.x=6-i*8.35;g.add(car);
  }
  g.userData.kind='modern-electric-train';
 }else{
  /* Паровозы оставлены основным типом для 1914, 1936 и 1945 годов. */
  var loco=mkSteamLocomotive(e,c);g.add(loco);
  var tender=mkTender(e);tender.position.x=-4.85;g.add(tender);
  for(i=0;i<3;i++){
   var freight=e===3&&i!==1,coach=mkHistoricalCoach(e,c,i,freight);
   coach.position.x=-9.2-i*8.25;g.add(coach);
  }
  g.userData.kind='steam-train';
 }
 g.userData.era=e;return g;
}
/* ---------- единый стиль военных миниатюр ---------- */
function ell(g,sx,sy,sz,c,x,y,z){var m=new T.Mesh(US,mat(c));m.scale.set(sx,sy,sz);m.position.set(x,y,z);g.add(m);return m;}
function rod(g,a,b,r0,r1,c,seg){
 var A=new T.Vector3(a[0],a[1],a[2]),B=new T.Vector3(b[0],b[1],b[2]),d=B.clone().sub(A),len=d.length();
 if(len<.001)return null;
 var rr1=r1||r0,key=[Math.round(r0*100),Math.round(rr1*100),Math.round(len*100),seg||8].join('|'),geo=RG[key]||(RG[key]=new T.CylinderGeometry(rr1,r0,len,seg||8)),m=new T.Mesh(geo,mat(c));
 m.position.copy(A.add(B).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());g.add(m);return m;
}
/* ---------- детализированный гражданский и железнодорожный транспорт по эпохам ---------- */
function wheel(g,x,y,z,r,thick,tire,hub,spokes){
 var key='roadwheel|'+r.toFixed(3)+'|'+thick.toFixed(3),geo=RG[key]||(RG[key]=new T.CylinderGeometry(r,r,thick,16,1));
 var m=new T.Mesh(geo,mat(tire));m.position.set(x,y,z);g.add(m);
 var capGeo=RG[key+'|cap']||(RG[key+'|cap']=new T.CylinderGeometry(r*.28,r*.28,thick*1.18,12));
 var cap=new T.Mesh(capGeo,mat(hub));cap.position.set(x,y+(y>=0?1:-1)*thick*.12,z);g.add(cap);
 if(spokes){
  var skey='wheelspokes|'+r.toFixed(3)+'|'+thick.toFixed(3)+'|'+spokes,sg=y>=0?1:-1,geoSp=RG[skey];
  if(!geoSp){
   var verts=[],half=Math.max(.018,r*.035),inner=r*.16,outer=r*.79;
   function quad(a,b,c,d){verts.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],a[0],a[1],a[2],c[0],c[1],c[2],d[0],d[1],d[2]);}
   for(var j=0;j<spokes;j++){
    var a=j/spokes*TP,nx=-Math.sin(a)*half,nz=Math.cos(a)*half,ix=Math.cos(a)*inner,iz=Math.sin(a)*inner,ox=Math.cos(a)*outer,oz=Math.sin(a)*outer,dep=thick*.11;
    var p1=[ix+nx,-dep,iz+nz],p2=[ox+nx,-dep,oz+nz],p3=[ox-nx,-dep,oz-nz],p4=[ix-nx,-dep,iz-nz];
    var q1=[ix+nx,dep,iz+nz],q2=[ox+nx,dep,oz+nz],q3=[ox-nx,dep,oz-nz],q4=[ix-nx,dep,iz-nz];
    quad(p1,p2,p3,p4);quad(q4,q3,q2,q1);quad(p1,q1,q2,p2);quad(p2,q2,q3,p3);quad(p3,q3,q4,p4);quad(p4,q4,q1,p1);
   }
   geoSp=new T.BufferGeometry();geoSp.setAttribute('position',new T.BufferAttribute(new Float32Array(verts),3));geoSp.computeVertexNormals();RG[skey]=geoSp;
  }
  var spokesMesh=new T.Mesh(geoSp,mat(hub));spokesMesh.position.set(x,y+sg*thick*.20,z);g.add(spokesMesh);
 }
 return m;
}
function streetTypes(e){
 if(e===1)return ['touring1914','horseCarriage','horseCarriage','delivery1914','roadster1914'];
 if(e===2)return ['sedan1936','sedan1936','bus1936','lorry1936','coupe1936'];
 if(e===3)return ['jeep1945','militaryTruck1945','staffCar1945','militaryTruck1945','jeep1945'];
 return ['sedan2024','suv2024','bus2024','van2024','sedan2024','delivery2024'];
}
function roadWheels(g,xs,width,z,r,tire,hub,spokes){
 xs.forEach(function(x){[-1,1].forEach(function(side){wheel(g,x,side*width,z,r,.19,tire,hub,spokes);});});
}
function mkStreetVehicle(e,type,color){
 var g=new T.Group(),dark=0x202326,rubber=0x171a1c,glass=0x263d49,chrome=e===1?0x9c8350:0x8c9295,body=color||0x586348;
 function win(x,y,z,w,h){bx(g,w,.045,h,glass,x,y,z);bx(g,w+.10,.055,.055,chrome,x,y,z-.03);}
 if(e===1){
  if(type==='horseCarriage'){
   /* Конный экипаж: деревянные спицы, кузов-карета, оглобли и пара лошадей. */
   bx(g,1.75,1.22,.55,0x563c2b,-.35,0,.94);bx(g,1.35,1.16,.22,0x7a4d2e,-.35,0,1.50);
   bx(g,.20,1.40,.65,0x493326,-.35,0,1.64);bx(g,1.55,1.28,.13,0x35271f,-.35,0,2.12);
   roadWheels(g,[-1.08,.38],.72,.92,.55,0x2e2119,0x927444,12);
   [-.4,.4].forEach(function(y){rod(g,[.35,y,.85],[1.8,y,1.0],.035,.035,0x765333);});
   [-.42,.42].forEach(function(y){
    ell(g,.62,.25,.32,0x76503a,2.10,y,1.00);rod(g,[1.95,y,1.05],[2.23,y,1.50],.13,.09,0x76503a,8);ell(g,.20,.16,.16,0x76503a,2.32,y,1.52);
    for(var k=0;k<4;k++){var xx=1.78+(k%2)*.48,yy=y+(k<2?-.08:.08);rod(g,[xx,yy,.90],[xx+(k%2?.08:-.08),yy,.18],.07,.05,0x5e412f);}
    rod(g,[1.6,y,1.18],[.55,y,1.72],.025,.025,0x4b3324);
   });
   g.userData.vehicleType='horseCarriage';g.userData.era=1;return g;
  }
  if(type==='roadster1914'){
   /* Открытый довоенный спортивный roadster в духе Stutz Bearcat: длинный капот, низкое двухместное сиденье, отдельные крылья. */
   bx(g,3.85,1.20,.28,0x211d1a,-.10,0,.62);bx(g,1.45,.92,.60,body,.72,0,.82);bx(g,1.30,1.00,.14,0x171819,.72,0,1.41);
   bx(g,1.10,1.08,.56,0x4b3027,-.90,0,.80);bx(g,.85,.82,.16,0x241d19,-.90,0,1.46);
   bx(g,.06,.94,.58,glass,-.05,0,1.48);[-.40,.40].forEach(function(y){rod(g,[-.05,y,1.16],[-.05,y,1.96],.035,.035,chrome);});
   roadWheels(g,[-1.28,.97],.76,.52,.39,0x171a1c,0x97784b,12);
   bx(g,.10,.80,.66,chrome,1.56,0,.78);[-.42,.42].forEach(function(y){ell(g,.16,.15,.15,chrome,1.54,y,1.28);});
   ell(g,.34,.16,.34,0x1b1b1a,-1.80,0,.68);ell(g,.25,.13,.25,0x9b865d,-1.80,0,.68);
   g.userData.vehicleType='roadster1914';g.userData.era=1;return g;
  }
  if(type==='delivery1914'){
   /* Лёгкий довоенный моторный фургон: открытая водительская площадка и деревянный грузовой короб. */
   bx(g,3.55,1.30,.28,0x252525,-.05,0,.62);bx(g,1.06,1.18,.54,body,.98,0,.82);bx(g,.92,1.05,.14,0x17191a,.98,0,1.39);
   bx(g,2.02,1.18,.98,0x654b31,-1.00,0,.83);bx(g,2.04,1.22,.10,0x30271f,-1.00,0,1.84);
   for(var q=0;q<5;q++){bx(g,.06,.055,.82,0x8b6744,-1.82+q*.40,0,.93);}
   bx(g,.05,1.10,.60,glass,.22,0,1.47);[-.49,.49].forEach(function(y){rod(g,[.22,y,1.14],[.22,y,2.02],.03,.03,chrome);});
   roadWheels(g,[-1.28,1.18],.78,.52,.36,0x171a1c,0x987c50,12);
   bx(g,.10,.80,.62,chrome,1.58,0,.75);[-.42,.42].forEach(function(y){ell(g,.14,.14,.14,chrome,1.57,y,1.26);});
   g.userData.vehicleType='delivery1914';g.userData.era=1;return g;
  }
  /* Ранний открытый touring car образца Ford Model T: высокая посадка, прямые крылья, латунный радиатор и деревянные спицы. */
  bx(g,2.70,1.12,.28,0x252525,-.05,0,.66);bx(g,1.05,.86,.54,0x171819,.70,0,.84);bx(g,1.05,.94,.18,0x111314,.70,0,1.38);
  bx(g,1.04,1.04,.55,0x171819,-.76,0,.84);bx(g,.70,.90,.12,0x4a2d20,-.77,0,1.39);
  bx(g,.06,.92,.62,glass,-.10,0,1.52);[-.38,.38].forEach(function(y){rod(g,[-.10,y,1.18],[-.10,y,2.02],.035,.035,chrome);});
  bx(g,1.85,1.66,.08,0x171819,-.05,0,.55);
  roadWheels(g,[-.94,.90],.78,.53,.36,0x171a1c,0x9c8350,12);
  bx(g,.10,.78,.70,chrome,1.28,0,.78);for(var a=0;a<5;a++)bx(g,.025,.62,.025,0x514b43,1.34,-.26+a*.13,.85);
  [-.44,.44].forEach(function(y){ell(g,.17,.17,.17,chrome,1.23,y,1.27);ell(g,.105,.105,.105,0xe4cf91,1.35,y,1.28);});
  bx(g,.14,1.02,.08,0x252525,-1.48,0,.83);rod(g,[-1.0,-.48,1.12],[-.55,-.48,1.65],.025,.025,chrome);
  ell(g,.08,.08,.08,0x6e6252,-.10,-.30,1.82);
  g.userData.vehicleType='touring1914';g.userData.era=1;return g;
 }
 if(e===2){
  var bus=type==='bus1936',truck=type==='lorry1936',length=bus?4.8:truck?4.2:3.85,width=bus?1.82:1.62;
  bx(g,length,width,.42,0x25282a,-.05,0,.62);
  if(bus){
   bx(g,4.55,width,1.45,body,-.12,0,1.02);bx(g,4.30,width+.03,.18,0x292b2a,-.18,0,2.45);
   for(var q=0;q<7;q++){var wx=-1.82+q*.58;win(wx,width/2+.025,1.75,.43,.70);win(wx,-width/2-.025,1.75,.43,.70);}
   bx(g,.22,.07,.90,chrome,-2.36,0,1.27);
  }else if(type==='coupe1936'){
   /* Межвоенное двухдверное купе: длинный капот, короткая покатая крыша и отдельные крылья. */
   ell(g,1.72,.70,.48,body,-.10,0,1.12);bx(g,2.75,1.48,.38,body,-.10,0,.91);
   bx(g,1.50,1.30,.72,body,.38,0,1.42);bx(g,1.38,1.18,.54,glass,.38,0,1.52);
   win(-.12,width/2+.03,1.58,.72,.46);win(-.12,-width/2-.03,1.58,.72,.46);
   ell(g,.56,.14,.13,body,-1.23,.73,.92);ell(g,.56,.14,.13,body,-1.23,-.73,.92);
   roadWheels(g,[-1.22,1.16],.82,.52,.36,rubber,0x777a78,5);
   [-.52,.52].forEach(function(y){ell(g,.15,.13,.13,chrome,1.60,y,1.02);});
   g.userData.vehicleType=type;g.userData.era=2;return g;
  }else if(truck){
   bx(g,1.35,width,.92,body,.96,0,1.04);bx(g,1.10,1.42,.64,glass,1.02,0,1.72);bx(g,2.25,width,.85,0x715b3d,-1.15,0,1.00);
   for(var q=0;q<4;q++)bx(g,.08,.055,.82,0x463c2d,-2.15+q*.55,0,1.01);
  }else{
   ell(g,1.78,.72,.56,body,-.08,0,1.17);bx(g,2.20,1.45,.42,body,-.10,0,.95);
   bx(g,1.52,1.36,.74,body,.45,0,1.45);bx(g,1.40,1.18,.54,glass,.42,0,1.58);
   [-.68,.56].forEach(function(wx){win(wx,width/2+.025,1.61,.62,.54);win(wx,-width/2-.025,1.61,.62,.54);});
   ell(g,.16,.14,.14,chrome,1.92,-.52,1.07);ell(g,.16,.14,.14,chrome,1.92,.52,1.07);
  }
  roadWheels(g,truck?[-1.55,-.88,1.25]:bus?[-1.75,1.72]:[-1.28,1.20],width*.57,.53,truck?.39:.35,rubber,0x777a78,5);
  bx(g,.15,width+.16,.12,0x282b2c,1.93,0,.70);
  g.userData.vehicleType=type;g.userData.era=2;return g;
 }
 if(e===3){
  if(type==='jeep1945'){
   bx(g,3.15,1.55,.30,0x414d39,0,0,.70);bx(g,1.25,1.52,.62,0x4d5a41,.90,0,.94);bx(g,.82,1.38,.42,0x4d5a41,1.08,0,1.44);
   bx(g,.06,1.40,.62,0x263943,.28,0,1.56);[-.55,.55].forEach(function(y){rod(g,[.28,y,1.20],[.28,y,2.12],.035,.035,0x9a9d8b);});
   for(var k=0;k<7;k++)bx(g,.055,.055,.52,0x242a24,1.62,-.48+k*.16,.90);
   roadWheels(g,[-1.04,1.06],.82,.58,.42,0x252923,0x646a5d,5);
   ell(g,.39,.18,.39,0x343b32,-1.10,1.00,.64);ell(g,.39,.18,.39,0x343b32,-1.10,-1.00,.64);
   [-.56,.56].forEach(function(y){ell(g,.17,.17,.17,0xe0d4a0,1.58,y,1.18);});
   g.userData.vehicleType='jeep1945';g.userData.era=3;return g;
  }
  if(type==='militaryTruck1945'){
   bx(g,4.75,1.82,.38,0x444f3a,-.10,0,.68);bx(g,1.45,1.78,.94,0x4c5942,1.26,0,1.06);bx(g,1.16,1.52,.64,glass,1.29,0,1.62);
   bx(g,2.55,1.72,.08,0x4b523c,-1.23,0,1.10);bx(g,2.50,1.66,1.02,0x5a624c,-1.23,0,1.23);
   ell(g,.80,.85,.62,0x5d6655,-1.23,0,2.24);bx(g,.12,1.84,.12,0x343a30,-.10,0,1.84);
   roadWheels(g,[-1.75,-1.12,1.18],1.02,.62,.44,0x252925,0x666b60,6);
   g.userData.vehicleType=type;g.userData.era=3;return g;
  }
  /* Штабной седан 1940-х: закрытый кузов, отдельные крылья, ступенчатый багажник и круглые фары. */
  ell(g,1.85,.73,.52,0x49533f,-.10,0,1.10);bx(g,2.9,1.50,.34,0x46523d,-.08,0,.76);
  bx(g,1.75,1.32,.82,0x46523d,-.05,0,1.50);bx(g,1.62,1.22,.58,glass,-.08,0,1.57);
  [-.70,.57].forEach(function(wx){win(wx,.77,1.62,.55,.49);win(wx,-.77,1.62,.55,.49);});
  roadWheels(g,[-1.13,1.10],.82,.55,.39,0x252925,0x77796f,6);
  [-.53,.53].forEach(function(y){ell(g,.16,.13,.13,0xd7d0ac,1.52,y,1.02);});
  g.userData.vehicleType='staffCar1945';g.userData.era=3;return g;
 }
 /* Современные легковые автомобили, SUV, фургоны и автобусы. */
 var bus=type==='bus2024',van=type==='van2024'||type==='delivery2024',suv=type==='suv2024',len=bus?5.3:van?4.2:suv?4.15:3.9,wid=bus?1.95:1.76;
 bx(g,len,wid,.38,0x252a2d,-.08,0,.65);
 if(bus){
  bx(g,5.05,wid,1.62,body,-.05,0,1.08);ell(g,2.52,wid*.49,.27,body,-.05,0,2.55);
  for(var q=0;q<8;q++){var wx=-2.20+q*.62;win(wx,wid/2+.035,1.88,.47,.86);win(wx,-wid/2-.035,1.88,.47,.86);}
  bx(g,.22,.10,.82,chrome,2.40,0,1.22);
 }else if(van){
  bx(g,4.00,wid,1.35,body,-.12,0,1.05);bx(g,1.26,wid,1.10,body,1.24,0,1.18);
  win(1.16,wid/2+.03,1.78,.64,.65);win(1.16,-wid/2-.03,1.78,.64,.65);
  for(var q=0;q<3;q++){win(-.72+q*.58,wid/2+.03,1.75,.46,.54);win(-.72+q*.58,-wid/2-.03,1.75,.46,.54);}
 }else{
  ell(g,1.80,.77,.50,body,-.08,0,1.17);bx(g,2.52,1.55,.42,body,-.08,0,.94);
  var roof=suv?.94:.76;ell(g,roof,.69,.50,body,-.20,0,1.73);bx(g,1.48,1.30,.42,glass,-.19,0,1.69);
  [-.70,.55].forEach(function(wx){win(wx,wid/2+.035,1.68,.52,.45);win(wx,-wid/2-.035,1.68,.52,.45);});
  bx(g,.16,1.54,.12,0x9aa2a5,1.92,0,.73);
 }
 roadWheels(g,bus?[-1.92,1.90]:[-1.20,1.18],wid*.58,.56,bus?.40:.36,0x191d20,0x9ba1a5,5);
 [-.55,.55].forEach(function(y){ell(g,.13,.10,.10,0xe9ebd2,2.03,y,.99);ell(g,.10,.09,.09,0xb83229,-2.0,y,.96);});
 if(type==='suv2024'){bx(g,.16,.18,.36,0x252a2d,.48,wid/2+.11,1.75);bx(g,.16,.18,.36,0x252a2d,.48,-wid/2-.11,1.75);}
 g.userData.vehicleType=type;g.userData.era=4;return g;
}
function mkSteamLocomotive(e,c){
 var g=new T.Group(),body=e===1?0x242b2a:e===2?0x26352d:0x222725,metal=0x3b4140,trim=e===1?0x987544:0x777d78;
 /* рама, котёл и дымовая камера */
 bx(g,5.2,1.85,.42,0x1b2020,-.15,0,.62);
 rod(g,[-1.72,0,1.48],[1.82,0,1.48],.64,.64,body,16);ell(g,.68,.68,.68,0x303636,1.92,0,1.48);
 cy(g,.21,.76,body,1.52,0,2.06);cy(g,.30,.10,trim,1.52,0,2.76);cy(g,.28,.37,body,.15,0,2.04);cy(g,.19,.30,trim,-.75,0,1.98);
 bx(g,1.42,1.82,1.98,body,-2.15,0,.78);bx(g,1.58,2.0,.18,0x171b1b,-2.15,0,2.72);
 bx(g,.10,.95,.77,0x131b1c,-2.19,0,1.86);
 [-1,1].forEach(function(side){
  for(var j=0;j<3;j++){var x=-.90+j*.90;wheel(g,x,side*.96,.67,.59,.19,metal,trim,8);}
  wheel(g,2.10,side*.90,.44,.38,.16,metal,trim,6);wheel(g,-1.78,side*.90,.38,.30,.15,metal,trim,6);
  rod(g,[-1.02,side*1.08,.68],[.93,side*1.08,.68],.065,.065,trim,8);
  rod(g,[.93,side*1.08,.68],[1.80,side*1.08,.68],.055,.055,trim,8);
  bx(g,2.65,.10,.12,trim,.08,side*1.02,1.45);
 });
 bx(g,.14,1.96,.14,trim,2.66,0,.70);ell(g,.22,.20,.22,0xf0dda0,2.65,0,1.62);
 rod(g,[2.45,-.75,1.22],[2.80,-.75,1.22],.07,.07,trim,8);rod(g,[2.45,.75,1.22],[2.80,.75,1.22],.07,.07,trim,8);
 g.userData.kind='steam-locomotive';g.userData.era=e;return g;
}
function mkTender(e){
 var g=new T.Group(),body=e===1?0x252b29:e===2?0x29332e:0x262b29;
 bx(g,3.2,1.95,.36,0x1b2020,0,0,.55);bx(g,2.9,1.82,1.30,body,-.15,0,.88);
 bx(g,2.55,1.48,.35,0x171b19,-.15,0,2.20);ell(g,.85,.62,.27,0x171615,-.25,0,2.50);
 [-1,1].forEach(function(side){[-.95,.88].forEach(function(x){wheel(g,x,side*1.02,.45,.40,.16,0x343a38,0x888d85,8);});});
 return g;
}
function mkHistoricalCoach(e,c,index,freight){
 var g=new T.Group(),body=e===1?(index%2?0x3c493f:0x59352e):e===2?(index%2?0x34483d:0x59352e):0x514c3c,roof=e===3?0x292d2a:0x272b2a,glass=0x263c48;
 bx(g,7.15,2.05,.38,0x1c2221,-.15,0,.78);bx(g,6.95,1.96,1.58,body,-.15,0,1.08);
 ell(g,3.48,.97,.27,roof,-.15,0,2.70);bx(g,6.86,2.0,.10,0x8b7959,-.15,0,2.18);
 if(freight){
  bx(g,5.65,1.88,.95,0x655b46,-.25,0,1.48);bx(g,.10,1.92,.78,0x393e38,-.25,0,1.50);
  for(var k=0;k<4;k++)bx(g,.045,.045,1.10,0x9a8b6c,-2.25+k*1.28,1.01,1.31);
  bx(g,.90,.06,.78,0x3b4039,-.20,-1.02,1.48);
 }else{
  for(var k=0;k<6;k++){
   var x=-2.85+k*1.08;
   bx(g,.68,.06,.58,glass,x,1.02,1.68);bx(g,.68,.06,.58,glass,x,-1.02,1.68);
   bx(g,.075,.09,.70,0x99805b,x-.38,1.02,1.62);bx(g,.075,.09,.70,0x99805b,x+.38,-1.02,1.62);
  }
  bx(g,.60,.08,1.05,body,2.70,1.02,1.20);bx(g,.60,.08,1.05,body,2.70,-1.02,1.20);
 }
 [-1,1].forEach(function(side){
  [-2.30,2.05].forEach(function(x){
   bx(g,1.35,.20,.28,0x242a29,x,side*1.0,.57);
   wheel(g,x-.36,side*1.08,.43,.36,.15,0x353b3b,0x8d918c,8);
   wheel(g,x+.36,side*1.08,.43,.36,.15,0x353b3b,0x8d918c,8);
  });
  bx(g,.10,.12,.48,0x1b2020,3.40,side*1.04,1.02);
 });
 g.userData.kind=freight?'historical-freight-wagon':'historical-passenger-coach';g.userData.era=e;return g;
}
function mk1930sStreamlinerCar(c,index){
 var g=new T.Group(),metal=0xa9b2b5,roof=0x6d777c,glass=0x1e3440,stripe=index%2?0x7d3430:0x344c61;
 bx(g,7.55,2.04,.34,0x262b2c,-.10,0,.78);bx(g,7.38,1.98,1.44,metal,-.10,0,1.13);
 ell(g,3.62,.98,.30,roof,-.10,0,2.55);bx(g,7.20,2.00,.13,stripe,-.10,0,1.15);
 for(var k=0;k<6;k++){var x=-2.72+k*.98;bx(g,.73,.05,.62,glass,x,1.01,1.70);bx(g,.73,.05,.62,glass,x,-1.01,1.70);}
 if(index===0||index===2){var dir=index===0?1:-1;ell(g,.76,.92,.64,metal,dir*3.55,0,1.60);bx(g,.08,1.30,.58,glass,dir*4.08,0,1.72);[-.43,.43].forEach(function(y){ell(g,.12,.10,.12,0xf1dfac,dir*4.05,y,1.08);});}
 [-1,1].forEach(function(side){[-2.55,2.48].forEach(function(x){bx(g,1.12,.18,.24,0x383d3e,x,side*1.03,.58);wheel(g,x-.32,side*1.08,.42,.33,.15,0x343a3b,0x92999b,4);wheel(g,x+.32,side*1.08,.42,.33,.15,0x343a3b,0x92999b,4);});});
 g.userData.kind='1930s-streamliner-car';g.userData.era=2;return g;
}

function mkModernRailCar(c,end,index){
 var g=new T.Group(),body=0xb9c2c7,roof=0x89949a,glass=0x203b4c,stripe=index%2?0x1e6790:0x287a91;
 bx(g,7.75,2.18,.34,0x20282b,-.10,0,.83);bx(g,7.55,2.08,1.55,body,-.10,0,1.16);
 ell(g,3.72,1.02,.30,roof,-.10,0,2.68);bx(g,7.35,2.12,.16,stripe,-.10,0,1.20);
 for(var k=0;k<7;k++){
  var x=-3.05+k*.91;bx(g,.66,.05,.66,glass,x,1.07,1.76);bx(g,.66,.05,.66,glass,x,-1.07,1.76);
  bx(g,.055,.07,.78,0x87949a,x-.37,1.10,1.68);bx(g,.055,.07,.78,0x87949a,x+.37,-1.10,1.68);
 }
 bx(g,.44,.06,1.18,body,2.35,1.10,1.10);bx(g,.44,.06,1.18,body,2.35,-1.10,1.10);
 if(end){
  var nose=index===4?-1:1;
  ell(g,.82,.94,.70,body,nose*3.63,0,1.66);bx(g,.10,1.35,.62,glass,nose*4.23,0,1.81);
  [-.48,.48].forEach(function(y){ell(g,.13,.12,.13,0xf2eee0,nose*4.21,y,1.16);});
 }
 [-1,1].forEach(function(side){
  [-2.65,2.55].forEach(function(x){bx(g,1.18,.20,.28,0x343a3b,x,side*1.08,.62);wheel(g,x-.34,side*1.13,.43,.34,.15,0x252a2b,0x9fa7aa,5);wheel(g,x+.34,side*1.13,.43,.34,.15,0x252a2b,0x9fa7aa,5);});
 });
 if(index===1){
  bx(g,1.55,.86,.23,roof,-.45,0,2.96);bx(g,.10,.12,.88,0x343d40,-.45,.0,3.08);
  rod(g,[-1.10,-.40,3.00],[-.44,0,3.78],.035,.035,0x343d40);rod(g,[-1.10,.40,3.00],[-.44,0,3.78],.035,.035,0x343d40);rod(g,[-.44,0,3.78],[.22,.40,3.00],.035,.035,0x343d40);
 }
 g.userData.kind='modern-electric-railcar';g.userData.era=4;return g;
}

function uniform(e){return e===1?{coat:0x606d7a,pants:0x596474,helmet:0x4e5b68,web:0x66513b,boots:0x28292b}:
 e===2?{coat:0x6d7058,pants:0x555d49,helmet:0x555d4e,web:0x65533b,boots:0x292a25}:
 e===3?{coat:0x59694a,pants:0x596348,helmet:0x4d5c43,web:0x746044,boots:0x282923}:
 {coat:0x505c52,pants:0x414d45,helmet:0x414b45,web:0x343b37,boots:0x202522};}
function mkSoldier(c,e,v){
 var g=new T.Group(),u=uniform(e),skin=0xc99d7a,metal=e===4?0x68746d:0x454b4d,off=(v||0)%3;
 /* миниатюрная подставка и обувь */
 cy(g,.43,.075,0x242a2c,0,0,0);cy(g,.39,.035,c,0,0,.075);
 bx(g,.34,.25,.16,u.boots,.13,-.145,.09);bx(g,.34,.25,.16,u.boots,.13,.145,.09);
 /* ноги, колени и пояс */
 rod(g,[-.02,-.15,.22],[-.06,-.16,.78],.105,.13,u.pants);rod(g,[-.02,.15,.22],[-.06,.16,.78],.105,.13,u.pants);
 ell(g,.18,.16,.14,metal,.02,-.16,.58);ell(g,.18,.16,.14,metal,.02,.16,.58);
 bx(g,.54,.42,.13,0x403e35,0,0,.75);bx(g,.59,.46,.66,u.coat,-.015,0,.84);
 /* полы шинели / карманы / ремни */
 bx(g,.48,.48,.13,u.coat,-.045,0,.76);bx(g,.58,.055,.07,0x393a32,.035,0,1.18);
 bx(g,.12,.08,.19,u.web,.23,-.19,1.02);bx(g,.12,.08,.19,u.web,.23,.19,1.02);
 bx(g,.055,.045,.53,u.web,.08,-.13,1.22).rotation.y=-.23;
 bx(g,.055,.045,.53,u.web,.08,.13,1.22).rotation.y=-.23;
 /* руки и перчатки */
 rod(g,[.015,-.235,1.34],[.24,-.31,1.02],.105,.085,u.coat);
 rod(g,[.015,.235,1.34],[.24,.31,1.02],.105,.085,u.coat);
 ell(g,.12,.09,.10,e===4?0x343a35:skin,.26,-.32,.99);ell(g,.12,.09,.10,e===4?0x343a35:skin,.26,.32,.99);
 /* голова и эпохальная каска */
 ell(g,.30,.27,.34,skin,-.02,0,1.68);
 if(e===1){
  ell(g,.54,.48,.22,u.helmet,-.035,0,1.96);cy(g,.29,.07,u.helmet,-.035,0,1.91);
  var spike=new T.Mesh(new T.ConeGeometry(.10,.22,6),mat(0x8c8061));spike.rotation.x=Math.PI/2;spike.position.set(-.035,0,2.15);g.add(spike);
 }else if(e===4){
  ell(g,.56,.48,.23,u.helmet,-.035,0,1.96);bx(g,.28,.13,.09,0x313a35,.12,0,1.92);
  bx(g,.17,.08,.11,metal,-.06,-.27,1.83);bx(g,.17,.08,.11,metal,-.06,.27,1.83);
 }else{
  ell(g,.55,.49,.25,u.helmet,-.035,0,1.96);cy(g,.29,.055,u.helmet,-.035,0,1.91);
 }
 /* ранцевое снаряжение и отличительный знак */
 bx(g,.25,.40,.48,u.web,-.31,0,.99);bx(g,.27,.10,.10,0x3c3930,-.31,0,1.24);
 bx(g,.07,.07,.14,c,.02,-.255,1.38);bx(g,.07,.07,.14,c,.02,.255,1.38);
 /* винтовка: приклад, деревянная ложа и металлический ствол */
 rod(g,[.12,.37,1.35],[.62,.37,1.08],.055,.052,0x58432f);
 rod(g,[.40,.37,1.18],[.88,.37,1.04],.026,.018,metal);
 ell(g,.065,.065,.065,0x262a2c,.88,.37,1.04);
 if(e===4){bx(g,.18,.12,.12,0x222b29,.48,.32,1.14);bx(g,.11,.08,.10,0x6b756d,.31,-.34,1.02);}
 if(off===1){/* вариант с опущенным оружием */g.rotation.z=.035;}
 g.userData.kind='inf';return g;
}
function mkTank(c,e){
 var g=new T.Group(),body=e===2?0x6b7058:e===3?0x5d6b4c:0x46534a,dark=0x252a29,metal=0x788079;
 var hull=e===2?3.85:e===3?4.35:4.55,depth=e===2?2.03:e===4?2.48:2.28,trackN=e===2?5:e===4?7:6;
 /* нижний корпус, гусеницы и отдельные катки */
 bx(g,hull,depth,.82,body,-.05,0,.68);bx(g,hull-.55,depth-.5,.56,body,-.12,0,1.24);
 [-1,1].forEach(function(side){
  bx(g,hull+.20,.48,.78,dark,-.12,side*(depth/2+.12),.54);bx(g,hull-.15,.16,.48,body,-.12,side*(depth/2+.36),.56);
  for(var i=0;i<trackN;i++){
   var x=-hull/2+.42+i*((hull-.84)/(trackN-1));ell(g,.47,.16,.47,0x171b1b,x,side*(depth/2+.30),.55);
   ell(g,.23,.18,.23,metal,x,side*(depth/2+.39),.55);
  }
  ell(g,.50,.19,.50,0x171b1b,-hull/2+.12,side*(depth/2+.30),.55);ell(g,.50,.19,.50,0x171b1b,hull/2-.12,side*(depth/2+.30),.55);
  if(e===4){bx(g,1.15,.18,.42,0x59665b,-.7,side*(depth/2+.47),1.0);bx(g,.76,.18,.40,0x59665b,.65,side*(depth/2+.47),.98);}
 });
 /* башня: ранняя, классическая военная и современная низкая многослойная */
 var tr=e===2?.64:e===4?.82:.79,th=e===2?.46:e===4?.62:.55;
 var turret=cy(g,tr,th,body,-.12,0,e===4?1.58:1.62);turret.scale.x=1.05;turret.scale.y=e===2?.92:1.05;
 ell(g,tr*.60,tr*.70,e===4?.32:.27,body,-.12,0,e===4?1.92:1.93);
 var barrel=e===2?1.32:e===4?2.30:1.75;
 rod(g,[.35,0,1.78],[.35+barrel,0,1.78],e===2?.085:.105,e===2?.06:.075,metal);
 ell(g,.15,.15,.13,0x303936,-.58,-.38,1.98);ell(g,.15,.15,.13,0x303936,-.58,.38,1.98);
 bx(g,.24,.18,.08,c,.05,-depth/2-.12,1.26);bx(g,.24,.18,.08,c,.05,depth/2+.12,1.26);
 bx(g,.34,.26,.09,metal,-1.62,0,1.69);bx(g,.38,.28,.08,dark,1.73,0,1.25);
 if(e===2){/* заклёпки и ранняя командирская башенка */for(var j=0;j<5;j++)ell(g,.08,.08,.08,metal,-1.2+j*.48,-depth/2-.23,1.13);}
 if(e===3){/* наружные ящики и запасные траки */bx(g,.72,.44,.36,0x645b45,-1.05,depth/2+.15,1.35);bx(g,.58,.34,.28,0x645b45,-1.65,-depth/2-.15,1.24);}
 if(e===4){/* динамическая защита, приборы наблюдения и антенна */
  for(var q=0;q<3;q++){bx(g,.48,.24,.30,0x59665b,-1.0+q*.72,depth/2+.48,1.38);bx(g,.48,.24,.30,0x59665b,-1.0+q*.72,-depth/2-.48,1.38);}
  bx(g,.42,.34,.18,0x26302d,-.58,.34,2.16);rod(g,[-1.42,.45,1.85],[-1.38,.45,2.7],.025,.018,metal);
 }
 g.userData.kind='tank';g.userData.era=e;return g;
}
function mkArtillery(c,e){
 var g=new T.Group(),base=e===4?0x53604f:e===3?0x626c4d:e===2?0x6c7059:0x555e68,dark=0x282b2b;
 bx(g,2.25,1.25,.25,base,-.25,0,.40);bx(g,1.35,.86,.35,0x494b45,-.25,0,.66);
 /* колёса на общей оси */
 rod(g,[-.35,-1.05,.55],[-.35,1.05,.55],.09,.09,0x252827);
 [-1,1].forEach(function(s){ell(g,.60,.19,.60,dark,-.35,s*.92,.55);ell(g,.34,.20,.34,metalColor(e),-.35,s*1.02,.55);});
 rod(g,[.05,0,.92],[2.20,0,1.43],.13,.085,0x363a39,10);
 ell(g,.19,.19,.15,0x303433,.06,0,.93);
 bx(g,.32,.16,.12,c,-.88,0,.56);
 g.userData.kind='art';return g;
}
function metalColor(e){return e===1?0x8a8b83:e===4?0x77847b:0x77786c;}
function mkHorse(c,e){
 var g=new T.Group(),coat=e===1?0x795b43:0x76513a,mane=0x32271f,dark=0x282725;
 /* корпус, грудь, шея и голова лошади */
 ell(g,1.46,.72,.76,coat,-.18,0,.98);ell(g,.62,.56,.66,coat,.53,0,1.08);
 rod(g,[.38,0,1.22],[.88,0,1.86],.26,.19,coat,10);ell(g,.52,.34,.38,coat,1.02,0,1.91);
 ell(g,.14,.12,.14,mane,1.29,-.10,1.99);ell(g,.14,.12,.14,mane,1.29,.10,1.99);
 rod(g,[.45,0,1.72],[.98,0,2.02],.06,.045,mane);rod(g,[-.75,0,1.13],[-1.28,0,.82],.10,.055,mane);
 /* четыре ноги с копытами */
 [[-.68,-.23],[-.68,.23],[.48,-.23],[.48,.23]].forEach(function(p,i){
  var kneeX=p[0]+(i<2?-.08:.06),footX=kneeX+(i%2?.04:-.04),y=p[1];
  rod(g,[p[0],y,.88],[kneeX,y,.43],.105,.075,coat);rod(g,[kneeX,y,.43],[footX,y,.13],.075,.055,coat);
  bx(g,.25,.18,.12,dark,footX+.04,y,.02);
 });
 /* седло и всадник */
 ell(g,.78,.62,.20,0x4e3327,-.12,0,1.43);bx(g,.62,.56,.10,c,-.16,0,1.56);
 var rider=mkSoldier(c,e,1);rider.remove(rider.children[1]);rider.remove(rider.children[0]);rider.scale.setScalar(.78);rider.position.set(-.16,0,1.48);g.add(rider);
 g.userData.kind='cav';return g;
}
function mkVehicle(c,e,kind){
 var g=new T.Group(),body=e===4?0x48554d:e===3?0x586348:0x666a55,dark=0x222727;
 if(kind==='truck'){
  bx(g,3.65,1.82,.82,body,-.05,0,.72);bx(g,1.30,1.72,1.05,body,1.02,0,1.18);
  bx(g,.82,1.58,.48,0x273238,1.25,0,1.45);bx(g,1.35,1.74,.12,metalColor(e),1.05,0,1.04);
  bx(g,1.65,1.76,.18,0x45483f,-1.02,0,1.18);
 }else{
  bx(g,4.1,2.45,.82,body,-.05,0,.72);bx(g,2.30,2.22,.72,body,-.18,0,1.48);
  bx(g,.9,1.65,.32,0x273238,.92,0,1.55);cy(g,.33,.28,dark,-.85,0,2.15);
  rod(g,[.20,0,1.95],[1.75,0,1.95],.065,.045,metalColor(e));
  [-1,1].forEach(function(s){bx(g,4.18,.42,.76,dark,-.05,s*1.32,.60);for(var i=0;i<5;i++)ell(g,.35,.15,.35,0x1e2322,-1.65+i*.78,s*1.48,.58);});
 }
 /* фары, окна и маркировка */
 [-1,1].forEach(function(s){ell(g,.16,.11,.13,0xd9d5a5,1.86,s*.60,1.02);bx(g,.12,.08,.07,c,-.25,s*1.28,1.30);});
 g.userData.kind=kind;return g;
}
function mkArmouredCar1914(c){
 /* Ранняя бронемашина на автомобильном шасси — не танк: высокая рубленая бронекабина,
    открытые колёса со спицами, радиатор и лёгкий пулемёт. */
 var g=new T.Group(),body=0x59614e,dark=0x252a28,metal=0x777b70;
 bx(g,4.05,1.78,.42,dark,-.05,0,.62);
 bx(g,2.15,1.72,.62,body,-.78,0,.92);
 bx(g,1.72,1.62,1.05,body,.78,0,1.20);
 bx(g,1.35,1.42,.78,body,.86,0,1.78);
 bx(g,.10,1.30,.72,0x263b43,.28,0,1.90);
 bx(g,.10,1.10,.08,metal,-.02,0,2.32);
 /* плоская крыша с командирской площадкой, но без башни танка */
 bx(g,1.30,1.48,.12,0x424a3f,.78,0,2.21);
 cy(g,.36,.15,0x303832,.55,0,2.31);
 rod(g,[.72,0,2.34],[1.68,0,2.52],.045,.035,0x363b38,8);
 bx(g,.12,.08,.08,c,.02,-.88,1.14);bx(g,.12,.08,.08,c,.02,.88,1.14);
 roadWheels(g,[-1.28,1.24],.96,.55,.43,0x292923,0x8e7950,12);
 /* капотные жалюзи, крылья, фары, боковые бронелисты и заклёпки */
 for(var i=0;i<6;i++)bx(g,.035,.92,.035,0x343936,-1.76+i*.13,0,1.05);
 [-1,1].forEach(function(side){
  bx(g,2.65,.08,.12,0x424a3f,-.05,side*.95,1.34);
  for(var j=0;j<5;j++)ell(g,.045,.045,.045,metal,-.05+j*.36,side*.91,1.61);
  ell(g,.14,.14,.14,0xe1d6a5,1.88,side*.58,1.02);
  ell(g,.10,.10,.10,0x7d2220,-1.95,side*.56,.86);
 });
 g.userData.kind='armoured-car';g.userData.vehicleType='armouredCar1914';g.userData.era=1;return g;
}
function mkUnit(k,c,e){
 if(k==='inf')return mkSoldier(c,e,0);
 if(k==='tank')return e===1?mkArmouredCar1914(c):mkTank(c,e);
 if(k==='cav'&&e<=2)return mkHorse(c,e);
 if(k==='art')return mkArtillery(c,e);
 if(k==='truck')return mkVehicle(c,e,'truck');
 if(k==='apc'||k==='ifv')return mkVehicle(c,e,'apc');
 return mkSoldier(c,e,0);
}
function formation(c,e,idx,army){
 var g=new T.Group(),mix={inf:5,tank:0,art:1,cav:0,truck:0,apc:0},x;
 if(e===1){mix={inf:5,tank:0,art:1,cav:2,truck:0,apc:0};}
 else if(e===2){mix={inf:5,tank:1,art:1,cav:1,truck:0,apc:0};}
 else if(e===3){mix={inf:5,tank:2,art:1,cav:0,truck:0,apc:0};}
 else{mix={inf:4,tank:1,art:1,cav:0,truck:0,apc:1};}
 /* Состав из дерева армии имеет приоритет, но не выводит на карту десятки одинаковых фигур. */
 try{
  var tree=G.armyx&&G.armyx.u||[],root=tree.filter(function(u){return u&&u.l===4&&u.p===null;})[idx],tot={inf:0,arm:0,art:0,cav:0},walk=function(id){tree.filter(function(u){return u.p===id;}).forEach(function(u){var kids=tree.some(function(v){return v.p===u.id;});if(kids)walk(u.id);else if(tot[u.t]!==undefined)tot[u.t]+=Math.max(1,Number(u.m)||1);});};
  if(root){Object.keys(tot).forEach(function(k){tot[k]=0;});walk(root.id);var sum=tot.inf+tot.arm+tot.art+tot.cav;if(sum>0){mix.inf=tot.inf?Math.max(2,Math.round(7*tot.inf/sum)):0;mix.tank=e>=2&&tot.arm?Math.max(1,Math.round(3*tot.arm/sum)):0;mix.art=tot.art?Math.max(1,Math.round(2*tot.art/sum)):0;mix.cav=e<=2&&tot.cav?Math.max(1,Math.round(2*tot.cav/sum)):0;}}
 }catch(ignore){}
 var pts=[[-3.4,-2.3],[-1.8,-2.3],[-.2,-2.3],[1.4,-2.3],[3,-2.3],[-2.6,2.2],[-.7,2.2],[1.2,2.2],[3.1,2.2]],n=0;
 function put(k){var u=mkUnit(k,c,e),p=pts[n%pts.length];u.position.set(p[0],p[1],0);u.rotation.z=0;g.add(u);n++;}
 for(x=0;x<mix.inf;x++)put('inf');for(x=0;x<mix.cav;x++)put('cav');for(x=0;x<mix.tank;x++)put('tank');for(x=0;x<mix.art;x++)put('art');for(x=0;x<mix.apc;x++)put('apc');for(x=0;x<mix.truck;x++)put('truck');
 rod(g,[-4.6,-3.2,.08],[-4.6,-3.2,2.65],.035,.035,0x8a8b86);bx(g,.68,.10,.42,c,-4.22,-3.2,2.13);
 g.userData.army=army&&army.n||((idx+1)+'-я армия');g.userData.index=idx;return g;
}
function mkMis(kind){var g=new T.Group(),m;
 if(kind==='m'){m=cy(g,.7,7,0xeeeeee,0,0,0);m.rotation.y=Math.PI/2;m=new T.Mesh(new T.ConeGeometry(.7,2,8).rotateX(Math.PI/2),mat(0xcc3333));m.rotation.y=Math.PI/2;m.position.set(3.9,0,0);g.add(m);sp(g,1.1,0xff9922,-4.2,0,0);}
 else{bx(g,3,.5,.3,0x4a4f55,0,0,0);var a=bx(g,2.4,5,.2,0x4a4f55,-.6,2.2,0);a.rotation.z=.9;a=bx(g,2.4,5,.2,0x4a4f55,-.6,-2.2,0);a.rotation.z=-.9;sp(g,.5,0xff5522,-2,0,0);}
 return g;}
function mkQuad(){var g=new T.Group();bx(g,1.8,1.8,.6,0x2b2f36,0,0,0);var p=[[1.6,1.6],[-1.6,1.6],[1.6,-1.6],[-1.6,-1.6]];g.userData.rot=p.map(function(q){var r=cy(g,1,.12,0x888888,q[0],q[1],.5);return r;});g.userData.led=sp(g,.4,0xff2222,0,0,.2);return g;}

/* ---------- построение динамики ---------- */
function clear(a){a.forEach(function(o){sc.remove(o.g||o);if(o.s)sc.remove(o.s);if(o.t)sc.remove(o.t);});a.length=0;}
function validLL(a,b){return typeof a==='number'&&typeof b==='number'&&isFinite(a)&&isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180;}
function markerPoint(m){
 if(m&&m.lat!=null&&m.lng!=null&&validLL(Number(m.lat),Number(m.lng)))return[Number(m.lat),Number(m.lng)];
 var label=String(m&&m.label||''),target=String(m&&m.target||''),hit=null;
 for(var i=0;i<cities.length;i++){var nm=cities[i].n;if(nm&&(label.toLowerCase().indexOf(nm.toLowerCase())>=0||target.toLowerCase()===nm.toLowerCase())){hit=cities[i];break;}}
 if(hit)return[hit.lat,hit.lng];
 var p=cen(m&&m.target);if(p&&m&&/^(north|south|east|west)$/.test(m.offset||'')){var d=.55,dx=String(m.offset)==='east'?1:String(m.offset)==='west'?-1:0,dy=String(m.offset)==='north'?1:String(m.offset)==='south'?-1:0;p=[p[0]+dy*d,p[1]+dx*d/Math.max(.25,Math.cos(p[0]*Math.PI/180))];}
 return p;
}
function geoLerp(a,b,t){return a&&b?[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]:null;}
function pathPoint(path,t){if(!Array.isArray(path)||path.length<2)return null;var total=0,l=[];for(var i=1;i<path.length;i++){var d=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);l.push(d);total+=d;}if(!total)return path[0];var need=total*Math.max(0,Math.min(1,t));for(i=0;i<l.length;i++){if(need<=l[i])return geoLerp(path[i],path[i+1],l[i]?need/l[i]:0);need-=l[i];}return path[path.length-1];}
function armyPosition(i,a){
 var own=cen(G.player),plans=G.gov&&G.gov.plans||[],p=null,j;
 for(j=0;j<plans.length;j++){if(plans[j]&&Array.isArray(plans[j].arm)&&plans[j].arm.some(function(v){return Number(v)===i;})){p=plans[j];break;}}
 if(p){
  if(p.geo&&p.geo.type==='off'&&Array.isArray(p.geo.axes)&&p.geo.axes.length){var ax=p.geo.axes[0],t=Number(ax.prog!=null?ax.prog:p.progress!=null?p.progress:a.progress)||0,route=ax.path||ax.points;
   if(route&&route.length>1)return pathPoint(route,Math.max(.06,Math.min(.96,t)));
   if(Array.isArray(ax.from)&&Array.isArray(ax.to))return geoLerp(ax.from,ax.to,Math.max(.08,Math.min(.92,t||.18)));}
  var target=cen(p.target);if(p.type==='def'&&target)return target;if(target&&own)return geoLerp(own,target,Math.max(.12,Math.min(.85,Number(a.progress)||.28)));
 }
 if(a&&a.lat!=null&&a.lng!=null&&validLL(Number(a.lat),Number(a.lng)))return[Number(a.lat),Number(a.lng)];
 if(a&&a.f){var f=cen(a.f);if(f&&own)return geoLerp(own,f,.48);if(f)return f;}
 return own;
}
function warPts(){
 var W=[],p=window.G&&G.player&&cen(G.player),pc=p?col(G.player):0x3a9bb8;
 wars().slice(0,4).forEach(function(n){var q=cen(n);if(p&&q)W.push({n:n,p:p,q:q,f:geoLerp(p,q,.5),pc:pc,ec:col(n),count:8});});
 (G.mapMarkers||[]).forEach(function(m){if(!m||(m.type!=='unit'&&m.type!=='battle'))return;var loc=markerPoint(m),to=cen(m.toward),target=cen(m.target),from=to||p||loc;
  if(!loc&&target&&p)loc=geoLerp(p,target,.5);if(!loc)loc=target||p;if(!loc)return;
  W.push({n:m.label||m.target||m.type,p:from||loc,q:target||loc,f:loc,pc:to?col(m.toward):pc,ec:/^#[0-9a-f]{6}$/i.test(m.color||'')?new T.Color(m.color).getHex():(target?col(m.target):0xcc3333),count:Math.max(1,Math.min(16,Number(m.count)||6)),marker:m});
 });
 return W.slice(0,10);
}
function battleGroup(W,e){
 var g=new T.Group(),r=rg(hs(W.n+'|battle')),side,ix,k,u,cc;
 for(side=0;side<2;side++){
  cc=side?W.ec:W.pc;
  var n=Math.max(3,Math.min(8,Math.round((W.count||8)*.55)));
  for(ix=0;ix<n;ix++){k='inf';if(e===1&&ix===n-1)k='cav';else if(e>=2&&ix===n-1)k='tank';u=mkUnit(k,cc,e);u.position.set((side?1:-1)*(6+r()*3)+(r()-.5)*1.8,(ix%4-1.5)*3.1+(r()-.5)*.8,0);u.rotation.z=side?Math.PI:0;g.add(u);}
  u=mkUnit('art',cc,e);u.position.set((side?1:-1)*10,7,0);u.rotation.z=side?Math.PI:0;g.add(u);
 }
 g.userData.fl=[];for(ix=0;ix<4;ix++)g.userData.fl.push(sp(g,.72,0xffbb55,(r()-.5)*18,(r()-.5)*13,2.1));return g;
}
function unitMarkerGroup(W,e){
 var g=new T.Group(),n=Math.max(2,Math.min(10,Number(W.count)||5)),i,k,u;
 /* Все группы WR имеют единый контракт анимации: даже если у маркера нет вспышек, массив существует. */
 g.userData.fl=[];
 for(i=0;i<n;i++){
  k='inf';if(e===1&&i===n-1)k='cav';else if(e>=2&&i===n-1)k='tank';
  u=mkUnit(k,W.pc,e);u.position.set((i%5-2)*2.5,Math.floor(i/5)*3.2,0);u.rotation.z=0;g.add(u);
 }
 return g;
}
function combatPoints(){return WP.filter(function(W){return!W.marker||W.marker.type==='battle';});}
function build(){var e=era();clear(PL);clear(TR);clear(WR);clear(AR);clear(DR);clear(ST);clear(FX);if(rails){sc.remove(rails);if(rails.geometry)rails.geometry.dispose();if(rails.material)rails.material.dispose();rails=null;}
 WP=warPts();var fronts=combatPoints(),w=fronts.length>0,i,civ=e===1?2:e===2?5:e===3?4:10;
 var pc=[0x6b7a8f,0x8a6a4a,0xb03a3a,0x3a6aa0];
 for(i=0;i<civ&&cities.length;i++){var g=mkPlane(e,e===4?'c':'a',e===1?pc[i%4]:e===4?0xf2f2f2:[0x9aa6b3,0xcfd5da,0x8f9a6a][i%3]),p={g:g,k:1,a:null,b:null,t:Math.random(),v:R(1.6,2.6),c:1};pick(p);addP(p);}
 if(w){var n=e===1?4:e===2?6:e===3?10:8;for(i=0;i<n;i++){var W=fronts[i%fronts.length],mine=i%2===0,cc=mine?W.pc:W.ec,k=e===3&&i%3===0?'b':'f';
   var q={g:mkPlane(e,k,e===4?(mine?0x4a5058:0x3a3f46):cc),k:1,a:mine?W.p:W.q,b:mine?W.q:W.p,t:Math.random(),v:R(2.2,3.4),W:W,mine:mine};addP(q);}}
 /* Реальные соединения Генштаба: на карте отображаются их действительные цели и планы. */
 var armies=G.gov&&G.gov.x&&Array.isArray(G.gov.x.ar)?G.gov.x.ar:[];
 armies.slice(0,8).forEach(function(a,ix){var pos=armyPosition(ix,a);if(!pos)return;var ag=formation(pc,e,ix,a);sc.add(ag);AR.push({g:ag,a:a,pos:pos,idx:ix});});
 RT=[];var by={};cities.forEach(function(c){(by[c.cn]=by[c.cn]||[]).push(c);});
 Object.keys(by).forEach(function(k){var Lc=by[k];if(Lc.length<2)return;var a=Lc.filter(function(c){return c.cap;})[0]||Lc[0],o=Lc.filter(function(c){return c!==a;}).map(function(c){return[c,Math.hypot(c.lat-a.lat,c.lng-a.lng)];}).sort(function(p,q){return p[1]-q[1];}).filter(function(p){return p[1]>.3&&p[1]<25;});
  if(!o.length)return;var m=mkRoute(a,o[0][0],hs(a.n+o[0][0].n));RT.push(m);
  [1,2].forEach(function(n){if(!o[n]||o[n][1]>18)return;var jp=m.pts[Math.floor(m.pts.length*(n===1?.4:.7))];RT.push(mkRoute(o[n][0],{lat:jp[0],lng:jp[1],n:'j'+n},hs(o[n][0].n)));});});
 var tot=0;RT.forEach(function(R){R.off=tot;tot+=R.pts.length-1;});
 var trainStride=Math.max(1,Math.ceil(RT.length/18)),trainNo=0;RT.forEach(function(R,ri){if(ri%trainStride!==0)return;var variant=e===2&&trainNo%4===0?'streamliner':null,tg=mkTrain(e,ownCol(R.a),variant);sc.add(tg);TR.push({g:tg,R:R,s:Math.random()*R.len,dir:trainNo%2?-1:1,v:e===4?1.3:.7});trainNo++;});
 if(tot){var geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(new Float32Array(tot*6),3));rails=new T.LineSegments(geo,new T.LineBasicMaterial({color:0x2a2420}));rails.frustumCulled=false;sc.add(rails);}
 WP.forEach(function(W){var g=W.marker&&W.marker.type==='unit'?unitMarkerGroup(W,e):battleGroup(W,e);sc.add(g);WR.push({g:g,W:W});
  if(e===4&&(!W.marker||W.marker.type==='battle')){for(var j=0;j<2;j++){var q=mkQuad();sc.add(q);DR.push({g:q,W:W,ph:R()*6.28,w:R(.5,.9)});}}});
}
function addP(p){var s=new T.Mesh(UB,new T.MeshBasicMaterial({color:0,transparent:true,opacity:.25}));s.scale.set(8,5,.1);p.s=s;sc.add(s);sc.add(p.g);PL.push(p);}
function pick(p){var c=cities[(Math.random()*cities.length)|0],d=cities[(Math.random()*cities.length)|0];p.a=[c.lat,c.lng];p.b=[d.lat,d.lng];}

/* ---------- кадр ---------- */
function pt(la,ln){var p=M.latLngToContainerPoint([la,ln]);return[p.x,-p.y/COS];}
function put(o,la,ln,k,z){var q=pt(la,ln);o.position.set(q[0],q[1],z||0);o.scale.setScalar(k);return q;}
function strike(kind){var F=combatPoints(),W=F[(Math.random()*F.length)|0];if(!W)return;var mine=Math.random()<.4,from=mine?W.p:W.q,to=mine?W.q:W.p,tg=cities.filter(function(c){return Math.hypot(c.lat-to[0],c.lng-to[1])<7;}),c=tg[(Math.random()*tg.length)|0],g=mkMis(kind);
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
  if(!g||g.userData.era!==e||g.userData.lod!==lod){if(bb<=0){if(!g)continue;}else{bb--;if(g)freeCity(g);g=C[c.n]=mkCity(c,e,lod);g.userData.era=e;g.userData.t=G.turn;g.userData.lod=lod;sc.add(g);}}
  g.visible=true;put(g,c.lat,c.lng,k,0);var cs=g.userData.cars,ph=g.userData.paths;for(var j=0;j<cs.length;j++){var q=cs[j],u=q.u;q.visible=z>=9;if(!q.visible)continue;u.s+=u.v*dt;if(u.s>u.L)u.s=-u.L;if(u.s<-u.L)u.s=u.L;
  var pa=ph[u.p],A=pa[0],o=pa[1];q.position.set(Math.cos(A)*u.s-Math.sin(A)*o,Math.sin(A)*u.s+Math.cos(A)*o,.25);q.rotation.z=A+(u.v<0?3.1416:0);q.scale.setScalar(Math.min(8,Math.max(.8,k*.9))/k);}}
 /* поезда */
 var arr=rails&&rails.geometry.attributes.position.array,bd2=M.getBounds();
 RT.forEach(function(R){var on=z>=7&&!(R.bb[2]<bd2.getSouth()||R.bb[0]>bd2.getNorth()||R.bb[3]<bd2.getWest()||R.bb[1]>bd2.getEast()),n=R.pts.length-1,o=R.off*6,q;R.on=on;
  if(!on){if(arr)arr.fill(0,o,o+n*6);return;}R.sp=R.pts.map(function(p){return pt(p[0],p[1]);});
  if(arr)for(q=0;q<n;q++){var A=R.sp[q],B2=R.sp[q+1],u=o+q*6;arr[u]=A[0];arr[u+1]=A[1];arr[u+2]=.3;arr[u+3]=B2[0];arr[u+4]=B2[1];arr[u+5]=.3;}});
 TR.forEach(function(r){var R=r.R;r.g.visible=!!R.on;if(!R.on)return;r.s+=r.dir*r.v*dt;if(r.s>R.len){r.s=R.len;r.dir=-1;}if(r.s<0){r.s=0;r.dir=1;}
  var cu=R.cum,ix=1;while(ix<cu.length-1&&cu[ix]<r.s)ix++;var f=(r.s-cu[ix-1])/((cu[ix]-cu[ix-1])||1),A=R.sp[ix-1],B2=R.sp[ix];
  r.g.position.set(A[0]+(B2[0]-A[0])*f,A[1]+(B2[1]-A[1])*f,.3);r.g.scale.setScalar(kv*1.3);r.g.rotation.z=Math.atan2(B2[1]-A[1],B2[0]-A[0])+(r.dir<0?Math.PI:0);});
 if(rails){rails.visible=z>=7;rails.geometry.attributes.position.needsUpdate=true;}
 /* самолёты */
 PL.forEach(function(p){var vis=z>=7;p.g.visible=p.s.visible=vis;if(!vis)return;var L=Math.hypot(p.b[0]-p.a[0],p.b[1]-p.a[1])||1;p.t+=p.v*dt/L;
  if(p.t>=1){p.t=0;if(p.W){var t=p.a;p.a=p.b;p.b=t;}else{p.a=p.b;var d=cities[(Math.random()*cities.length)|0];p.b=[d.lat,d.lng];}}
  var f=function(t){return[p.a[0]+(p.b[0]-p.a[0])*t,p.a[1]+(p.b[1]-p.a[1])*t];},P=f(p.t),P2=f(Math.min(1,p.t+.02)),A=pt(P[0],P[1]),B=pt(P2[0],P2[1]),al=(8+16*Math.sin(Math.PI*p.t))*kv*p.k;
  p.g.position.set(A[0],A[1],al);p.g.scale.setScalar(kv*p.k);p.g.rotation.z=Math.atan2(B[1]-A[1],B[0]-A[0]);p.s.position.set(A[0],A[1],.2);p.s.scale.set(8*kv*p.k,5*kv*p.k,.1);p.s.rotation.z=p.g.rotation.z;});
 /* армии и боевые группы */
 AR.forEach(function(r){var pos=armyPosition(r.idx,r.a)||r.pos,home=!(r.a&&r.a.f)&&!(G.gov&&G.gov.plans||[]).some(function(p){return p&&Array.isArray(p.arm)&&p.arm.some(function(v){return Number(v)===r.idx;});});r.g.visible=z>=8&&!!pos;if(!r.g.visible)return;put(r.g,pos[0],pos[1],kw,0);if(home){var rows=Math.ceil(AR.length/3);r.g.position.x+=((r.idx%3)-1)*18*kw;r.g.position.y+=(Math.floor(r.idx/3)-(rows-1)/2)*18*kw;}});
 WR.forEach(function(r){var on=z>=8;r.g.visible=on;if(!on)return;put(r.g,r.W.f[0],r.W.f[1],kw,0);var flashes=r.g&&r.g.userData&&Array.isArray(r.g.userData.fl)?r.g.userData.fl:[];flashes.forEach(function(m){if(m)m.visible=Math.random()<.07;});});
 /* дроны и ракеты (современность, только война) */
 DR.forEach(function(d){var on=z>=7;d.g.visible=on;if(!on)return;var la=d.W.f[0]+.9*Math.sin(tt*d.w+d.ph),ln=d.W.f[1]+1.4*Math.cos(tt*d.w+d.ph);put(d.g,la,ln,kv*1.6,16*kv);var rot=d.g&&d.g.userData&&Array.isArray(d.g.userData.rot)?d.g.userData.rot:[];rot.forEach(function(r){if(r&&r.rotation)r.rotation.z=tt*30;});if(d.g.userData&&d.g.userData.led)d.g.userData.led.visible=Math.floor(tt*2)%2===0;});
 if(e===4&&combatPoints().length&&z>=7){spT-=dt;if(spT<=0){spT=R(2,4.5);strike(Math.random()<.55?'m':'d');}}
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
function detach(){if(raf)cancelAnimationFrame(raf);raf=0;if(cv&&cv.parentNode)cv.parentNode.removeChild(cv);try{rd&&rd.dispose();}catch(e){}if(rails){try{rails.geometry&&rails.geometry.dispose();rails.material&&rails.material.dispose();}catch(e){}}M=null;rd=null;C={};PL=[];TR=[];WR=[];AR=[];DR=[];ST=[];FX=[];rails=null;sig='';cw=ch=0;}
function attach(m){M=m;cv=document.createElement('canvas');cv.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;z-index:450;pointer-events:none;display:none';m.getContainer().appendChild(cv);bd_=document.createElement('div');bd_.style.cssText='position:absolute;left:8px;bottom:8px;z-index:460;font:10px system-ui;color:#9fd;background:rgba(0,0,0,.45);padding:2px 6px;border-radius:4px;pointer-events:none';bd_.textContent='3D: ожидание';m.getContainer().appendChild(bd_);
 rd=new T.WebGLRenderer({canvas:cv,alpha:true,antialias:true});rd.setPixelRatio(Math.min(2,window.devicePixelRatio||1));rd.setClearColor(0,0);
 sc=new T.Scene();cam=new T.OrthographicCamera(-1,1,1,-1,1,9000);sc.add(new T.HemisphereLight(0xdfe8ff,0x4a4a40,.95));var dl=new T.DirectionalLight(0xfff2d8,.7);dl.position.set(-.5,-.4,.8);sc.add(dl);
 m.on('zoomstart',function(){cv.style.display='none';});m.on('zoomend',chk);if(!cities.length)load();}
function chk(){if(!M||!cv)return;var on=M.getZoom()>=7&&window.G&&G.player;cv.style.display=on?'block':'none';if(on&&!raf){t0=performance.now();raf=requestAnimationFrame(frame);}if(!on&&raf){cancelAnimationFrame(raf);raf=0;}}
setInterval(function(){try{var m=window.map;if(!m||!window.L||!window.G||!G.player){if(M)detach();return;}
 if(m!==M){if(M)detach();attach(m);}chk();if(bd_&&bd_.style.color!=='rgb(255, 128, 128)')bd_.textContent='3D: зум '+M.getZoom()+(M.getZoom()<7?' (приблизьте до 7)':' · городов '+cities.length);
 var s=era()+'|'+G.player+'|'+(G.turn||0)+'|'+wars().join(',')+'|'+JSON.stringify((G.mapMarkers||[]).filter(function(x){return x&&(x.type==='unit'||x.type==='battle');}).map(function(x){return[x.type,x.target,x.toward,x.lat,x.lng,x.count,x.color,x.turn,x.label];}))+'|'+JSON.stringify((G.gov&&G.gov.x&&G.gov.x.ar||[]).map(function(x){return[x.n,x.f,x.order,x.target,x.progress];}))+'|'+JSON.stringify((G.gov&&G.gov.plans||[]).map(function(x){return[x.id,x.type,x.target,x.arm,x.progress,x.geo||null];}))+'|'+JSON.stringify((G.armyx&&G.armyx.u||[]).map(function(x){return[x.id,x.p,x.l,x.t,x.m];}));
 if(s!==sig&&cities.length){sig=s;build();}}catch(e){bad(e);}},700);
window.VESTARA3D={_mk:mkCity,_route:mkRoute,_sty:styleOf,_unit:mkUnit,_formation:formation,_plane:mkPlane,_train:mkTrain,_street:mkStreetVehicle,_streetTypes:streetTypes,_unitMarker:unitMarkerGroup,_battleGroup:battleGroup,rebuild:function(){sig='';}};
})();
