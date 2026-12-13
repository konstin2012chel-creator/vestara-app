(function () {
'use strict';

var THREE = window.THREE;
if (!THREE) throw new Error('VSKINS requires Three.js r128');

var CACHE = Object.create(null);
var MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
var PI = Math.PI;

var DATA = [
['christmas_tree','Деревья','Ёлка'],['gift_box','Подарки','Подарок'],['snowman','Снежные фигуры','Снеговик'],
['light_garland','Освещение','Гирлянда'],['sleigh_sack','Зимний транспорт','Сани с мешком'],['street_lamp','Освещение','Фонарь'],
['wreath','Украшения','Рождественский венок'],['bauble','Украшения','Новогодний шар'],['ice_sculpture','Лёд','Ледяная скульптура'],
['ice_castle_tower','Постройки','Снежный замок-башня'],['candy_cane','Украшения','Леденец-трость'],['gingerbread_house','Постройки','Пряничный домик'],
['gingerbread_man','Украшения','Пряничный человечек'],['christmas_candle','Освещение','Свеча'],['candle_holder','Освещение','Подсвечник'],
['stocking','Украшения','Рождественский носок'],['bell','Украшения','Колокольчик'],['star_topper','Украшения','Звезда на ёлку'],
['snowflake','Украшения','Снежинка'],['pine_cone','Природа','Сосновая шишка'],['holly_branch','Природа','Ветка падуба'],
['mistletoe','Природа','Омела'],['winter_berry_branch','Природа','Ветка с ягодами'],['wrapped_log','Декор','Полено с лентой'],
['firewood_stack','Декор','Поленница'],['wooden_crate','Декор','Деревянный ящик'],['lantern_handheld','Освещение','Ручной фонарь'],
['ice_lantern','Освещение','Ледяной фонарик'],['snow_globe','Украшения','Снежный шар'],['music_box','Декор','Музыкальная шкатулка'],
['toy_train','Игрушки','Игрушечный поезд'],['rocking_horse','Игрушки','Лошадка-качалка'],['teddy_bear_scarf','Игрушки','Медведь с шарфом'],
['wooden_nutcracker','Игрушки','Щелкунчик'],['toy_drum','Игрушки','Барабан'],['toy_soldier','Игрушки','Игрушечный солдатик'],
['skates','Зимний спорт','Коньки'],['ski_pair','Зимний спорт','Лыжи'],['snowshoes','Зимний спорт','Снегоступы'],
['sled','Зимний спорт','Детские санки'],['snow_shovel','Зимний инвентарь','Лопата для снега'],['ice_bucket','Зимний декор','Ведёрко со льдом'],
['frozen_fountain','Постройки','Замёрзший фонтан'],['snow_bench','Уличный декор','Заснеженная скамья'],['snow_fence','Уличный декор','Снежный забор'],
['winter_mailbox','Уличный декор','Почтовый ящик'],['christmas_market_stall','Постройки','Рождественский торговый ларёк'],
['snowy_pine_stump','Природа','Заснеженный пень'],['snowy_rock','Природа','Заснеженный камень'],['ice_arch','Постройки','Ледяная арка'],
['ice_crystal_cluster','Лёд','Кристаллы льда'],['snow_drift','Природа','Сугроб'],['winter_bird_feeder','Природа','Кормушка для птиц'],
['birdhouse_snow','Природа','Заснеженный скворечник'],['hot_cocoa_mug','Декор','Кружка какао']
];

function C(hex) { return new THREE.Color(hex); }
function makeBuilder() {
  var parts = [];
  function push(g, hex, x, y, z, rx, ry, rz, sx, sy, sz) {
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx||0,ry||0,rz||0));
    m.compose(new THREE.Vector3(x||0,y||0,z||0),q,new THREE.Vector3(sx===undefined?1:sx,sy===undefined?1:sy,sz===undefined?1:sz));
    g.applyMatrix4(m);
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    var col=C(hex), n=g.attributes.position.count, a=new Float32Array(n*3);
    for(var i=0;i<n;i++){a[i*3]=col.r;a[i*3+1]=col.g;a[i*3+2]=col.b;}
    g.setAttribute('color',new THREE.BufferAttribute(a,3));
    parts.push(g);
  }
  function box(w,h,d,c,x,y,z,rx,ry,rz){push(new THREE.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz);}
  function sphere(r,c,x,y,z,sx,sy,sz,seg){push(new THREE.SphereGeometry(r,seg||10,Math.max(6,Math.floor((seg||10)*.65))),c,x,y,z,0,0,0,sx,sy,sz);}
  function cyl(rt,rb,h,c,x,y,z,n,rx,ry,rz){push(new THREE.CylinderGeometry(rt,rb,h,n||10),c,x,y,z,rx,ry,rz);}
  function cone(r,h,c,x,y,z,n,rx,ry,rz){push(new THREE.ConeGeometry(r,h,n||8),c,x,y,z,rx,ry,rz);}
  function torus(r,t,c,x,y,z,rx,ry,rz,n){push(new THREE.TorusGeometry(r,t,5,n||12),c,x,y,z,rx,ry,rz);}
  function line(a,b,r,c){var A=new THREE.Vector3(a[0],a[1],a[2]),B=new THREE.Vector3(b[0],b[1],b[2]),d=B.clone().sub(A),mid=A.clone().add(B).multiplyScalar(.5);var g=new THREE.CylinderGeometry(r,r,d.length(),6);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));g.translate(mid.x,mid.y,mid.z);push(g,c,0,0,0);}
  function ribbon(points,r,c){for(var i=0;i<points.length-1;i++)line(points[i],points[i+1],r,c);}
  function tree(s){cyl(.13,.19,.4,0x68452d,0,.2*s,0,8);for(var i=0;i<4;i++){var y=(.52+i*.34)*s,rad=(.72-i*.14)*s;cone(rad,.9*s,i%2?0x14552e:0x1d6939,0,y,0,9);for(var j=0;j<5;j++){var a=j*PI*2/5+i*.45;sphere(.065*s,0xd5b34d,Math.cos(a)*rad*.68,y-.12*s,Math.sin(a)*rad*.68,1,1,1,7);}}sphere(.11*s,0xffd75a,0,1.9*s,0,1,1,1,8);}
  function gift(c,s){box(.72*s,.6*s,.65*s,c,0,.3*s,0);box(.12*s,.63*s,.67*s,0xe9d69a,0,.31*s,0);box(.74*s,.1*s,.67*s,0xe9d69a,0,.62*s,0);torus(.12*s,.03*s,0xe9d69a,-.1*s,.75*s,0,0,0,0,10);torus(.12*s,.03*s,0xe9d69a,.1*s,.75*s,0,0,0,0,10);}
  function snowman(){sphere(.42,0xf1f4f4,0,.42,0,1,1,1,12);sphere(.3,0xf4f7f7,0,1.05,0,1,1,1,12);sphere(.22,0xf7f8f8,0,1.5,0,1,1,1,12);cyl(.22,.22,.07,0x222222,0,1.75,0,10);cyl(.15,.15,.25,0x252525,0,1.9,0,10);cone(.07,.27,0xe77827,0,1.5,.23,8,PI/2);for(var i=0;i<2;i++)sphere(.03,0x171717,i?.1:-.1,1.57,.19,1,1,1,6);for(var j=0;j<3;j++)sphere(.04,0x272727,0,.7+j*.17,.39,1,1,1,6);ribbon([[-.23,1.25,.04],[0,1.15,.25],[.24,1.22,.04]],.045,0x9b1d2b);line([-.34,1.08,0],[-.7,.86,0],.04,0x6a4328);line([.34,1.08,0],[.7,.86,0],.04,0x6a4328);}
  function lantern(ice){var m=ice?0x91b6c8:0x292c2c;box(.42,.07,.42,m,0,.08,0);box(.32,.44,.32,ice?0x9bd8e7:0x9b7c42,0,.34,0);for(var i=0;i<4;i++){var a=i*PI/2;line([Math.cos(a)*.19,.1,Math.sin(a)*.19],[Math.cos(a)*.19,.59,Math.sin(a)*.19],.022,m);}cone(.32,.2,m,0,.68,0,4);sphere(.07,0xffd36b,0,.38,0,1,1.5,1,7);torus(.17,.023,m,0,.87,0,PI/2,0,0,10);}
  function build(id){
    switch(id){
    case 'christmas_tree':tree(1);break;
    case 'gift_box':gift(0xb32635,1);break;
    case 'snowman':snowman();break;
    case 'light_garland':var pts=[];for(var i=0;i<=16;i++){var x=-1+i/8;pts.push([x,1.1-.28*Math.sin(i/16*PI),0]);}ribbon(pts,.022,0x28583b);for(var b=0;b<8;b++)sphere(.055,[0xffdf63,0xd94b42,0x5b9ed4,0x72c77a][b%4],-.88+b*.25,.95-.28*Math.sin((b+1)/9*PI),0,1,1,1,7);break;
    case 'sleigh_sack':box(1.05,.18,.55,0x8c2826,0,.5,0);box(1.05,.3,.07,0x6d211e,0,.72,-.23);box(1.05,.3,.07,0x6d211e,0,.72,.23);for(var s=-1;s<=1;s+=2)ribbon([[-.65,.18,s*.24],[-.5,.06,s*.24],[.45,.06,s*.24],[.7,.22,s*.24]],.04,0xd1b36a);sphere(.31,0x9c2025,.12,.95,0,1,.9,.8,10);sphere(.25,0x8a2025,-.17,1.05,.02,1,.9,.8,10);break;
    case 'street_lamp':cyl(.055,.085,1.6,0x343434,0,.8,0,8);lantern(false);line([0,1.45,0],[0,1.7,0],.04,0x343434);break;
    case 'wreath':torus(.55,.12,0x245b34,0,.65,0,PI/2,0,0,20);for(var w=0;w<9;w++){var a=w*PI*2/9;sphere(.1,0x286b3b,Math.cos(a)*.55,.65,Math.sin(a)*.55,1.3,.6,.6,7);}for(var r=0;r<5;r++){var aa=r*PI*2/5;sphere(.075,0xb51e2d,Math.cos(aa)*.56,.65+Math.sin(aa)*.56,.08,1,1,1,7);}break;
    case 'bauble':sphere(.36,0xc52c39,0,.5,0,1,1,1,14);cyl(.07,.07,.1,0xd4b45c,0,.87,0,8);torus(.05,.016,0xe5cf8b,0,.94,0,PI/2,0,0,10);break;
    case 'ice_sculpture':cone(.2,1.4,0x9ed9ed,0,.7,0,6);cone(.12,1,0xc3efff,-.24,.5,.02,6);cone(.13,1.1,0x80c7e4,.25,.55,-.02,6);box(.85,.1,.5,0x9fcddd,0,.05,0);break;
    case 'ice_castle_tower':cyl(.5,.62,1.45,0x9ed9ed,0,.72,0,8);cone(.62,.65,0xc8f1ff,0,1.78,0,8);for(var t=0;t<8;t++){var a=t*PI/4;box(.16,.34,.16,0xb9e8f6,Math.cos(a)*.5,1.62,Math.sin(a)*.5);}for(var q=0;q<4;q++)box(.2,.3,.055,0x6baec8,0,.55+q*.24,.51);break;
    case 'candy_cane':cyl(.065,.065,.8,0xf6f2e9,0,.42,0,8);torus(.15,.065,0xf6f2e9,.1,.83,0,PI/2,0,0,10);ribbon([[-.05,.2,.08],[.05,.38,.08],[-.05,.56,.08],[.06,.74,.08],[.12,.88,.08]],.022,0xc72d38);break;
    case 'gingerbread_house':box(.85,.62,.75,0x9a542b,0,.35,0);cone(.72,.5,0x7d2c25,0,.9,0,4,0,PI/4,0);box(.2,.34,.05,0x5d2b1d,0,.22,.4);for(var g=-1;g<=1;g++)sphere(.055,0xffffff,g*.22,1.05,.2,1,1,1,6);break;
    case 'gingerbread_man':sphere(.21,0xb87942,0,.75,0,1,1.25,.6,9);sphere(.17,0xb87942,0,1.12,0,1,1,.6,9);for(var z=-1;z<=1;z+=2){line([0,.88,0],[z*.35,.7,0],.07,0xb87942);line([0,.58,0],[z*.19,.28,0],.075,0xb87942);sphere(.025,0x211c19,z*.07,1.16,.15,1,1,1,5);}for(var n=0;n<3;n++)sphere(.03,0xe8d8a4,0,.85-n*.13,.13,1,1,1,5);break;
    case 'christmas_candle':cyl(.15,.17,.7,0xe9dfbd,0,.35,0,10);cyl(.025,.025,.1,0x3c3023,0,.75,0,6);sphere(.06,0xffa52f,0,.84,0,.7,1.4,.7,7);break;
    case 'candle_holder':cyl(.23,.16,.1,0xb68b42,0,.05,0,10);cyl(.07,.09,.38,0xb68b42,0,.28,0,8);cyl(.11,.11,.38,0xe9dfbd,0,.66,0,10);sphere(.055,0xffb33e,0,.89,0,.7,1.4,.7,7);break;
    case 'stocking':sphere(.2,0xb32635,0,.5,0,.85,1.4,.5,9);sphere(.18,0xb32635,.12,.24,0,1.2,.65,.5,9);box(.4,.13,.42,0xf2eee3,0,.82,0);break;
    case 'bell':sphere(.25,0xe0bb58,0,.25,0,1,.75,1,10);cyl(.07,.07,.26,0xd8b14d,0,.38,0,10);torus(.05,.02,0xb68b42,0,.52,0,PI/2,0,0,8);sphere(.05,0x8b632b,0,.02,0,1,1,1,6);break;
    case 'star_topper':for(var st=0;st<5;st++){var a=st*PI*2/5-PI/2,b=(st+.5)*PI*2/5-PI/2;line([0,.65,0],[Math.cos(a)*.48,.65+Math.sin(a)*.48,0],.05,0xf2c84b);line([Math.cos(a)*.48,.65+Math.sin(a)*.48,0],[Math.cos(b)*.2,.65+Math.sin(b)*.2,0],.04,0xf2c84b);}sphere(.1,0xffdf75,0,.65,.03,1,1,.5,7);break;
    case 'snowflake':for(var f=0;f<6;f++){var a=f*PI/3,ex=Math.cos(a)*.65,ey=Math.sin(a)*.65;line([0,.7,0],[ex,.7+ey,0],.03,0xe6f7ff);for(var side=-1;side<=1;side+=2){var ang=a+side*.75;line([Math.cos(a)*.4,.7+Math.sin(a)*.4,0],[Math.cos(a)*.4+Math.cos(ang)*.2,.7+Math.sin(a)*.4+Math.sin(ang)*.2,0],.02,0xc8e9f8);}}break;
    case 'pine_cone':cone(.25,.68,0x85502c,0,.34,0,9);for(var pc=0;pc<3;pc++)for(var pj=0;pj<6;pj++){var a=pj*PI/3+pc*.5;sphere(.07,0x9b6337,Math.cos(a)*(.18-pc*.04),.16+pc*.2,Math.sin(a)*(.18-pc*.04),1,1.2,.7,6);}break;
    case 'holly_branch':line([-.6,.2,0],[.6,.8,0],.03,0x69452b);for(var h=0;h<5;h++){var x=-.4+h*.2;sphere(.17,0x1d6035,x,.45,.05,1.4,.55,.3,7);sphere(.06,0xb51f2b,.3+h*.04,.65,.1,1,1,1,6);}break;
    case 'mistletoe':line([-.5,.2,0],[.5,.8,0],.025,0x76513a);for(var ml=0;ml<6;ml++){var a=ml*PI/3;sphere(.16,0x78966b,Math.cos(a)*.28,.5+Math.sin(a)*.18,0,1.3,.55,.35,7);}for(var mb=0;mb<4;mb++)sphere(.05,0xf3eee0,(mb-1.5)*.08,.62,.12,1,1,1,6);break;
    case 'winter_berry_branch':line([-.65,.15,0],[.65,.8,0],.025,0x795034);for(var wb=0;wb<6;wb++)sphere(.1,0x347044,-.4+wb*.16,.3+wb*.08,0,1.5,.55,.3,7);for(var wr=0;wr<5;wr++)sphere(.055,0xc42a32,.2+(wr%3)*.1,.55+Math.floor(wr/3)*.1,.1,1,1,1,6);break;
    case 'wrapped_log':cyl(.17,.17,.85,0x8b5a35,0,.17,0,8,0,0,PI/2);torus(.17,.03,0xb52a36,-.2,.17,0,PI/2,0,0,8);torus(.17,.03,0xb52a36,.2,.17,0,PI/2,0,0,8);break;
    case 'firewood_stack':for(var fl=0;fl<3;fl++)for(var fj=0;fj<4;fj++)cyl(.12,.12,.75,fj%2?0x79502e:0x93643a,(fj-1.5)*.15,.12+fl*.22,0,7,0,0,PI/2);break;
    case 'wooden_crate':box(.7,.6,.7,0x8a603a,0,.3,0);for(var cr=0;cr<4;cr++){box(.1,.62,.035,0x63442d,-.25+cr*.17,.3,.36);box(.1,.62,.035,0x63442d,-.25+cr*.17,.3,-.36);}break;
    case 'lantern_handheld':lantern(false);break;
    case 'ice_lantern':lantern(true);sphere(.11,0x9fe7ff,0,.38,0,1,1.5,1,7);break;
    case 'snow_globe':cyl(.32,.32,.14,0x684a35,0,.07,0,10);sphere(.4,0x9ed6e7,0,.52,0,1,1,1,14);tree(.32);for(var sg=0;sg<8;sg++)sphere(.016,0xffffff,Math.cos(sg*2.4)*.23,.45+Math.sin(sg*2.4)*.2,.15,1,1,1,5);break;
    case 'music_box':box(.8,.32,.62,0x71452c,0,.16,0);box(.84,.07,.66,0xc99c4e,0,.36,0);torus(.2,.03,0xd7b75d,0,.42,0,0,0,0,12);cyl(.035,.035,.42,0xd7b75d,0,.65,0,7);sphere(.1,0xc7a04e,0,.9,0,1,1,1,7);break;
    case 'toy_train':box(.9,.32,.4,0xb42b30,0,.38,0);cyl(.15,.15,.28,0x376f9d,-.18,.68,0,8);cyl(.1,.1,.16,0x262626,-.18,.88,0,7);box(.28,.22,.36,0x24583a,.52,.4,0);for(var tw=0;tw<4;tw++)for(var ts=-1;ts<=1;ts+=2)cyl(.11,.11,.07,0x252525,-.3+tw*.22,.16,ts*.22,8,PI/2);break;
    case 'rocking_horse':sphere(.32,0x9a623a,0,.68,0,1.5,.7,.55,9);sphere(.18,0x9a623a,.34,.96,0,1,1,.8,8);line([.4,1.04,0],[.55,1.25,0],.06,0x9a623a);for(var rh=-1;rh<=1;rh+=2)line([rh*.2,.5,0],[rh*.24,.12,0],.05,0x70462c);ribbon([[-.5,.05,.16],[0,0,.16],[.5,.05,.16]],.04,0x70462c);break;
    case 'teddy_bear_scarf':sphere(.32,0x98633e,0,.42,0,1,1,.85,10);sphere(.23,0xa8744c,0,.94,0,1,1,.9,10);for(var ear=-1;ear<=1;ear+=2)sphere(.08,0xa8744c,ear*.2,1.12,0,1,1,1,7);sphere(.025,0x211c19,-.08,.98,.18,1,1,1,5);sphere(.025,0x211c19,.08,.98,.18,1,1,1,5);ribbon([[-.22,.8,.1],[0,.72,.18],[.22,.8,.1]],.06,0xb42c38);break;
    case 'wooden_nutcracker':box(.4,.65,.28,0x24563b,0,.5,0);sphere(.2,0xe4b98c,0,1.0,0,1,1,.8,9);cyl(.21,.21,.12,0xb52d30,0,1.24,0,8);box(.48,.07,.3,0xd3aa4d,0,.8,0);box(.28,.1,.3,0x242424,0,.14,0);for(var nu=-1;nu<=1;nu+=2)line([nu*.22,.68,0],[nu*.32,.34,0],.05,0xe4b98c);break;
    case 'toy_drum':cyl(.32,.32,.38,0xb72d34,0,.3,0,12);torus(.32,.03,0xd4b45b,0,.5,0,0,0,0,12);torus(.32,.03,0xd4b45b,0,.1,0,0,0,0,12);cyl(.32,.32,.02,0xe8dfc7,0,.5,0,12);break;
    case 'toy_soldier':box(.32,.5,.22,0x286143,0,.48,0);sphere(.16,0xd9a77d,0,.86,0,1,1,.8,8);cyl(.18,.18,.14,0xb52d30,0,1.04,0,8);box(.38,.06,.24,0xd4b24f,0,.68,0);for(var ts2=-1;ts2<=1;ts2+=2)line([ts2*.18,.62,0],[ts2*.28,.3,0],.05,0x286143);break;
    case 'skates':for(var sk=-1;sk<=1;sk+=2){box(.58,.14,.2,0x292f34,0,.24,sk*.19);box(.62,.025,.025,0xb8c6cc,0,.14,sk*.19);}break;
    case 'ski_pair':for(var si=-1;si<=1;si+=2){box(1.4,.06,.14,0x9b552c,0,.07,si*.18);sphere(.07,0x9b552c,.7,.07,si*.18,1,.5,1,6);}break;
    case 'snowshoes':for(var sh=-1;sh<=1;sh+=2){torus(.25,.03,0x785333,0,.15,sh*.23,PI/2,0,0,12);line([-.2,.15,sh*.23],[.2,.15,sh*.23],.02,0x785333);}break;
    case 'sled':box(.85,.1,.45,0xb52e32,0,.34,0);for(var sl=-1;sl<=1;sl+=2)ribbon([[-.55,.16,sl*.19],[-.42,.06,sl*.19],[.42,.06,sl*.19],[.58,.2,sl*.19]],.03,0x9b7044);break;
    case 'snow_shovel':box(.1,.68,.07,0x80552f,0,.46,0);box(.34,.25,.07,0xa8b5bb,0,.1,0);box(.26,.05,.09,0x6c472b,0,.83,0);break;
    case 'ice_bucket':cyl(.26,.2,.42,0x9dbcc8,0,.21,0,10);torus(.25,.02,0xcbdde3,0,.43,0,0,0,0,10);for(var ib=0;ib<4;ib++)cone(.06,.3,0xd6f3ff,Math.cos(ib*PI/2)*.1,.6,Math.sin(ib*PI/2)*.1,5);break;
    case 'frozen_fountain':cyl(.68,.75,.16,0x8faebb,0,.08,0,12);cyl(.28,.42,.48,0xa5cbd8,0,.38,0,9);cyl(.5,.5,.1,0x9dc6d5,0,.67,0,12);cone(.18,.75,0xc8f2ff,0,1.08,0,6);break;
    case 'snow_bench':box(1,.1,.3,0x795638,0,.5,0);box(1,.42,.08,0x795638,0,.82,-.12);for(var be=-1;be<=1;be+=2)line([be*.38,.06,-.1],[be*.38,.48,-.1],.04,0x64462f);box(1.04,.05,.32,0xe8f3f5,0,.59,0);break;
    case 'snow_fence':for(var fe=0;fe<5;fe++){box(.08,.78,.08,0x795333,-.62+fe*.31,.39,0);cone(.07,.12,0x795333,-.62+fe*.31,.84,0,4);}box(1.45,.08,.08,0x96663b,0,.3,0);box(1.45,.08,.08,0x96663b,0,.65,0);break;
    case 'winter_mailbox':box(.48,.58,.34,0xb52b32,0,.65,0);cyl(.23,.23,.28,0xb52b32,0,1.08,0,10,0,0,PI/2);box(.25,.03,.035,0x292929,0,.78,.18);cyl(.04,.04,.82,0x634a31,0,.24,0,7);break;
    case 'christmas_market_stall':box(1.2,.65,.75,0x8b4e2d,0,.32,0);box(1.4,.1,.9,0xb52c34,0,.72,0);cone(.74,.5,0x2d633f,0,1.0,0,4,0,PI/4,0);box(.85,.05,.07,0xd5b45e,0,.56,.4);break;
    case 'snowy_pine_stump':cyl(.32,.4,.45,0x765033,0,.22,0,9);cyl(.36,.36,.06,0xe7f0f2,0,.47,0,9);for(var sp=0;sp<5;sp++){var a=sp*PI*2/5;sphere(.1,0x28613b,Math.cos(a)*.32,.12,Math.sin(a)*.32,1,.6,1,6);}break;
    case 'snowy_rock':sphere(.44,0x6c777b,0,.25,0,1.3,.65,.9,9);sphere(.39,0xeaf3f5,-.04,.46,-.02,1.15,.35,.85,9);break;
    case 'ice_arch':line([-.7,.04,0],[-.7,1.1,0],.15,0x9bd8e9);line([.7,.04,0],[.7,1.1,0],.15,0x9bd8e9);ribbon([[-.7,1.1,0],[-.48,1.48,0],[0,1.65,0],[.48,1.48,0],[.7,1.1,0]],.14,0xc8f1fc);break;
    case 'ice_crystal_cluster':cone(.2,1.05,0xa4dcec,0,.52,0,6);cone(.15,.7,0xc8eff8,-.3,.35,.04,6);cone(.14,.8,0x8bc8de,.28,.4,-.04,6);cone(.11,.6,0xdff8ff,.08,.3,.25,6);break;
    case 'snow_drift':sphere(.62,0xeaf3f6,0,.18,0,1.5,.42,.8,12);sphere(.36,0xf7fbfc,-.3,.2,.02,1.2,.4,.8,10);break;
    case 'winter_bird_feeder':box(.52,.07,.42,0x795234,0,.7,0);box(.46,.26,.36,0x9a683c,0,.5,0);cone(.46,.34,0x8a332b,0,.85,0,4,0,PI/4,0);line([0,.25,0],[0,1.32,0],.02,0x795234);sphere(.06,0xe4c76d,0,.28,.22,1,1,1,6);break;
    case 'birdhouse_snow':box(.48,.54,.38,0x95623c,0,.43,0);cone(.44,.38,0x7e302b,0,.88,0,4,0,PI/4,0);torus(.085,.025,0x332b24,0,.45,.2,PI/2,0,0,10);box(.54,.04,.4,0xeaf4f5,0,1.05,0);break;
    case 'hot_cocoa_mug':cyl(.27,.22,.44,0xb52c35,0,.22,0,12);torus(.17,.05,0xb52c35,.27,.27,0,PI/2,0,0,10);cyl(.24,.24,.025,0x4b281d,0,.45,0,12);for(var cc=0;cc<2;cc++)sphere(.05,0xf1e3cf,-.07+cc*.14,.5,.07,1,.5,1,6);break;
    }
  }
  return {parts:parts,build:build};
}
function createGeometry(id){
  var b=makeBuilder();b.build(id);
  var count=0;for(var i=0;i<b.parts.length;i++)count+=b.parts[i].attributes.position.count;
  var pos=new Float32Array(count*3),nor=new Float32Array(count*3),col=new Float32Array(count*3),offset=0;
  b.parts.forEach(function(g){var p=g.attributes.position.array,n=g.attributes.normal.array,c=g.attributes.color.array;pos.set(p,offset);nor.set(n,offset);col.set(c,offset);offset+=p.length;g.dispose();});
  var out=new THREE.BufferGeometry();out.setAttribute('position',new THREE.BufferAttribute(pos,3));out.setAttribute('normal',new THREE.BufferAttribute(nor,3));out.setAttribute('color',new THREE.BufferAttribute(col,3));out.computeBoundingBox();out.computeBoundingSphere();return out;
}
function optionsKey(o){return [o.scale,o.rotationY,o.variant].join(':');}
var VSKINS={
  get:function(id,opts){
    if(!DATA.some(function(x){return x[0]===id;}))return null;
    opts=opts||{};var scale=opts.scale===undefined?1:Number(opts.scale),rot=opts.rotationY===undefined?0:Number(opts.rotationY),variant=opts.variant||'';
    var key=id+'|'+optionsKey({scale:scale,rotationY:rot,variant:variant});
    if(!CACHE[key]){
      var geo=createGeometry(id),mesh=new THREE.Mesh(geo,MAT);
      mesh.name=id;mesh.scale.setScalar(scale);mesh.rotation.y=rot;
      mesh.userData.vskinsId=id;mesh.userData.triangles=geo.attributes.position.count/3;
      CACHE[key]=mesh;
    }
    return CACHE[key].clone();
  },
  list:function(){return DATA.map(function(x){return {id:x[0],category:x[1],name:x[2]};});},
  categories:function(){var out={};DATA.forEach(function(x){(out[x[1]]||(out[x[1]]=[])).push(x[0]);});return out;},
  clearCache:function(){Object.keys(CACHE).forEach(function(k){CACHE[k].geometry.dispose();delete CACHE[k];});}
};
window.VSKINS=VSKINS;
})();
