/* VESTARA — портреты лидеров стран. Подключается одной строкой <script src="portraits.js"></script> после newsimg.js.
   Порядок поиска портрета: кэш браузера → файл portraits/<Имя>.jpg|png|webp в репозитории → фото из русской Википедии →
   (по желанию, если включено в настройках) рисунок ИИ: OpenAI с ключом игрока, потом бесплатный Pollinations.
   Если ничего не нашлось, показываются инициалы. Портрет можно загрузить вручную — он сохранится в браузере. */
(function(){
'use strict';
var LSK='vestara_portrait_cfg',DBN='vestara_portraits',MEM={},NEG={},BUSY={},sess={off:false,until:0,warned:false};
function $(id){return document.getElementById(id);}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function cfg(){var d={key:'',model:'gpt-image-2.5-flare',quality:'low',openai:true,gen:false},o={};try{o=JSON.parse(localStorage.getItem(LSK)||'{}');}catch(e){}
 for(var k in o)d[k]=o[k];return d;}
function saveCfg(c){try{localStorage.setItem(LSK,JSON.stringify(c));}catch(e){}}
function say(t){if(typeof window.toast==='function')window.toast(t);}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}

/* ---------- хранилище (IndexedDB) ---------- */
var dbp=null;
function db(){if(dbp)return dbp;dbp=new Promise(function(res,rej){try{var q=indexedDB.open(DBN,1);q.onupgradeneeded=function(){q.result.createObjectStore('p');};q.onsuccess=function(){res(q.result);};q.onerror=function(){rej(q.error);};}catch(e){rej(e);}});return dbp;}
function idb(mode,fn){return db().then(function(d){return new Promise(function(res,rej){var t=d.transaction('p',mode),r=fn(t.objectStore('p'));t.oncomplete=function(){res(r&&r.result);};t.onerror=function(){rej(t.error);};});}).catch(function(){return null;});}
function dbGet(k){return idb('readonly',function(s){return s.get(k);});}
function dbSet(k,b){return idb('readwrite',function(s){return s.put(b,k);});}
function dbDel(k){return idb('readwrite',function(s){return s.delete(k);});}
function dbClear(){return idb('readwrite',function(s){return s.clear();});}

/* ---------- лидеры ---------- */
function leaderOf(country){var L=window.G&&G.leaders;if(!L)return null;var k=String(country||'').trim().toLowerCase();
 for(var n in L){if(n.toLowerCase()===k){var l=L[n];return l&&!l.vacant&&l.name?{c:n,l:l}:null;}}return null;}
function keyOf(x){return(x.l.name||'')+'|'+(x.l.born||'');}
function yearNow(){var y=parseInt(String((window.G&&G.date)||''),10);return isNaN(y)?1950:y;}
function eraStyle(y){return y<1900?'formal oil painting portrait':y<1950?'black-and-white studio photograph, period style':y<1990?'color studio photograph, period style':'official portrait photograph';}
function promptOf(x){var l=x.l;return'Official head-and-shoulders portrait of '+l.name+', '+l.title+' of '+x.c+(l.born?', born '+l.born:'')+'. '+eraStyle(yearNow())+', dignified expression, period-appropriate formal attire, plain dark neutral background, no text, no watermark.';}
function initials(n){var w=String(n).split(/\s+/).filter(function(x){return x&&!/^[IVXLC]+$/.test(x);});return(w.length>1?w[0][0]+w[w.length-1][0]:(w[0]||'?').slice(0,2)).toUpperCase();}
function placeholder(x){var h=0,s=keyOf(x);for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;var a=h%360;
 var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl('+a+',35%,30%)"/><stop offset="1" stop-color="hsl('+((a+40)%360)+',40%,16%)"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><text x="50" y="62" font-size="38" text-anchor="middle" fill="#e8d9a8" font-family="Georgia,serif">'+esc(initials(x.l.name))+'</text></svg>';
 return'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);}


/* ---------- фото из русской Википедии ---------- */
var HINT={'Вильгельм II':'Вильгельм II (германский император)','Вильгельм Прусский (кронпринц)':'Вильгельм Прусский (1882—1951)','Карл I':'Карл I (император Австрии)','Георг V':'Георг V','Эдуард VIII':'Эдуард VIII',
 'Мехмед V Решад':'Мехмед V','Мехмед VI Вахидеддин':'Мехмед VI','Ёсихито (император Тайсё)':'Ёсихито','Хирохито':'Хирохито','Умберто II':'Умберто II','Вудро Вильсон':'Вильсон, Вудро',
 'Раймон Пуанкаре':'Пуанкаре, Раймон','Николай II':'Николай II','Юлиана':'Юлиана (королева Нидерландов)','Вильгельмина':'Вильгельмина (королева Нидерландов)','Елизавета II':'Елизавета II',
 'Дамаскинос':'Дамаскин (Папандреу)','Карл, граф Фландрский':'Карл (граф Фландрский)','Игнаций Мосцицкий':'Мосцицкий, Игнацы','Иосип Броз Тито':'Тито, Иосип Броз','Франклин Делано Рузвельт':'Рузвельт, Франклин Делано',
 'Гарри Трумэн':'Трумэн, Гарри','Адольф Гитлер':'Гитлер, Адольф','Иосиф Сталин':'Сталин, Иосиф Виссарионович','Чан Кайши':'Чан Кайши','Эдвард Бенеш':'Бенеш, Эдвард','Клемент Готвальд':'Готвальд, Клемент',
 'Болеслав Берут':'Берут, Болеслав','Эдвард Охаб':'Охаб, Эдвард','Шарль де Голль':'Де Голль, Шарль','Клемент Эттли':'Эттли, Клемент','Георгий Маленков':'Маленков, Георгий Максимилианович'};
function wBase(){return'https://ru.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages%7Cextracts%7Cinfo&inprop=url&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exchars=800';}
function wPick(j,yr){var P=(j&&j.query&&j.query.pages)||{},a=Object.keys(P).map(function(k){return P[k];}).filter(function(q){return q&&!q.missing&&q.thumbnail&&q.thumbnail.source;}).sort(function(m,n){return(m.index||99)-(n.index||99);});
 for(var i=0;i<a.length;i++){if(!yr||String(a[i].extract||'').indexOf(yr)>=0)return{url:a[i].thumbnail.source,page:a[i].fullurl,title:a[i].title};}return null;}
async function wikiLookup(x){var l=x.l,yr=l.born?String(l.born):'',nm=String(l.name).replace(/\s*\(.*\)\s*$/,'').trim(),tr=[];
 if(HINT[l.name])tr.push('&titles='+encodeURIComponent(HINT[l.name]));
 tr.push('&titles='+encodeURIComponent(nm));
 tr.push('&generator=search&gsrlimit=4&gsrsearch='+encodeURIComponent(nm+' '+String(l.title||'').split(/[,(]/)[0]));
 for(var i=0;i<tr.length;i++){try{var r=await fetch(wBase()+tr[i]);if(!r.ok)continue;var w=wPick(await r.json(),yr);if(w)return w;}catch(e){}}return null;}
function metaGet(){try{return JSON.parse(localStorage.getItem('vestara_portrait_src')||'{}');}catch(e){return{};}}
function metaSet(k,v){try{var m=metaGet();if(v)m[k]=v;else delete m[k];localStorage.setItem('vestara_portrait_src',JSON.stringify(m));}catch(e){}}

/* ---------- картинки ---------- */
function shrink(blob){return new Promise(function(res){try{if(!window.createImageBitmap){res(blob);return;}
 createImageBitmap(blob).then(function(bm){var s=Math.min(1,512/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.round(bm.width*s);c.height=Math.round(bm.height*s);
  c.getContext('2d').drawImage(bm,0,0,c.width,c.height);c.toBlob(function(b){res(b||blob);},'image/webp',.88);}).catch(function(){res(blob);});}catch(e){res(blob);}});}
function b64blob(b64){var bin=atob(b64),u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new Blob([u],{type:'image/png'});}
function probe(u){return new Promise(function(res){var im=new Image();im.onload=function(){res(true);};im.onerror=function(){res(false);};im.src=u;});}
async function staticFile(x){var base='portraits/'+encodeURI(String(x.l.name).replace(/\s+/g,'_')),ex=['.jpg','.png','.webp'];
 for(var i=0;i<ex.length;i++){if(await probe(base+ex[i]))return base+ex[i];}return null;}

async function viaOpenAI(p,c){
 var r=await fetch('https://api.openai.com/v1/images/generations',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+c.key},
  body:JSON.stringify({model:c.model,prompt:p,size:'1024x1024',quality:c.quality,n:1})});
 var j={};try{j=await r.json();}catch(e){}
 if(!r.ok){var e=new Error('openai');e.status=r.status;e.code=(j.error&&(j.error.code||j.error.type))||'';throw e;}
 var d=j.data&&j.data[0];if(!d)throw new Error('empty');
 if(d.b64_json)return b64blob(d.b64_json);
 if(d.url){var rr=await fetch(d.url);return await rr.blob();}
 throw new Error('empty');}
async function viaFree(p,seed){var u='https://image.pollinations.ai/prompt/'+encodeURIComponent(p)+'?width=512&height=512&nologo=true&seed='+seed,w=4000;
 for(var i=0;i<4;i++){try{var r=await fetch(u,{cache:'no-store'});if(r.ok&&/^image\//.test(r.headers.get('content-type')||''))return await r.blob();
  var ra=parseInt(r.headers.get('retry-after')||'0',10);w=ra>0?Math.min(ra,30)*1000:w*1.5;}catch(e){return null;}await sleep(w);}return null;}

function openaiReady(){var c=cfg();return c.openai&&c.key&&!sess.off&&Date.now()>sess.until;}
function onOpenAIError(e){var code=String(e&&e.code||''),st=e&&e.status;
 if(st===401||st===403||/invalid_api_key|insufficient_permissions|organization/i.test(code)){sess.off=true;say('Ключ OpenAI не подошёл или модель недоступна. Портреты делаю бесплатным способом.');}
 else if(st===402||/insufficient_quota|billing/i.test(code)){sess.off=true;say('Лимит OpenAI исчерпан. Дальше портреты рисуются бесплатным способом.');}
 else if(st===429){sess.until=Date.now()+60000;}
 /* отказ по правилам (content_policy_violation) и прочие ошибки: блокировать OpenAI не надо, этот портрет уйдёт в бесплатный путь */}
var Q=Promise.resolve();
function queue(fn){var p=Q.then(fn,fn);Q=p.then(function(){return sleep(1200);},function(){return sleep(1200);});return p;}

async function generate(x){var p=promptOf(x),blob=null,src='';
 if(openaiReady()){try{blob=await viaOpenAI(p,cfg());src='openai';}catch(e){onOpenAIError(e);}}
 if(!blob){var h=0,s=keyOf(x);for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;blob=await viaFree(p,h%100000);src='free';}
 if(!blob)return null;return{blob:await shrink(blob),src:src};}

/* портрет: Promise<url> или null */
function getPortrait(x,force){var k=keyOf(x);
 if(force){delete MEM[k];delete NEG[k];}
 if(MEM[k])return Promise.resolve(MEM[k]);
 if(BUSY[k])return BUSY[k];
 BUSY[k]=(async function(){
  if(!force){var b=await dbGet(k);if(b){return MEM[k]=URL.createObjectURL(b);}
   if(!NEG[k]){var f=await staticFile(x);if(f)return MEM[k]=f;NEG[k]=1;}}
  var w=await queue(function(){return wikiLookup(x);});
  if(w){var wb=null;try{var rr=await fetch(w.url);if(rr.ok)wb=await rr.blob();}catch(e){}
   if(wb){wb=await shrink(wb);await dbSet(k,wb);metaSet(k,{page:w.page,title:w.title});return MEM[k]=URL.createObjectURL(wb);}
   metaSet(k,{page:w.page,title:w.title});return MEM[k]=w.url;}
  if(!cfg().gen)return null;
  var g=await queue(function(){return generate(x);});
  if(!g)return null;metaSet(k,null);await dbSet(k,g.blob);return MEM[k]=URL.createObjectURL(g.blob);
 })().then(function(u){delete BUSY[k];return u;},function(){delete BUSY[k];return null;});
 return BUSY[k];}

/* ---------- интерфейс ---------- */
var css=document.createElement('style');css.textContent=
'.vx-lead{display:flex;gap:10px;align-items:center;margin:8px 0;cursor:pointer}'+
'.vx-ph{width:56px;height:56px;border-radius:10px;object-fit:cover;background:#1b1f29;border:1px solid rgba(232,217,168,.45);flex:none}'+
'.vx-ph.ld{animation:vxp 1.2s ease-in-out infinite}@keyframes vxp{50%{opacity:.55}}'+
'.vx-lead b{display:block;font-size:13px}.vx-lead small{color:#9aa3b2;font-size:11px;line-height:1.25;display:block}'+
'#vx-me{width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid rgba(232,217,168,.6);cursor:pointer;margin-right:8px;flex:none;align-self:center}'+
'#vx-modal{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.65);display:none;align-items:center;justify-content:center;padding:14px}'+
'#vx-modal.on{display:flex}#vx-box{background:#14171f;color:#e8eaf2;border:1px solid rgba(232,217,168,.35);border-radius:14px;max-width:460px;width:100%;max-height:92vh;overflow:auto;padding:16px}'+
'#vx-box img.big{width:100%;max-width:300px;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block;margin:0 auto 10px;background:#1b1f29}'+
'#vx-box h3{margin:0 0 2px;font-size:18px}#vx-box .sub{color:#9aa3b2;font-size:12px;margin-bottom:8px}#vx-box p{font-size:13px;line-height:1.45;margin:8px 0}'+
'#vx-box .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}#vx-box button{padding:7px 10px;border-radius:8px;border:1px solid #3a4152;background:#1f2430;color:#e8eaf2;cursor:pointer;font-size:12px}'+
'#vx-box label{display:block;font-size:12px;color:#9aa3b2;margin-top:8px}#vx-box input,#vx-box select{width:100%;box-sizing:border-box;padding:7px;border-radius:8px;border:1px solid #3a4152;background:#0f1218;color:#e8eaf2;margin-top:3px}'+
'#vx-box input[type=checkbox]{width:auto;margin-right:6px}#vx-box .st{font-size:12px;margin-top:8px}';
document.head.appendChild(css);

var cur=null;
function setImg(img,x,force){if(!img)return;var k=keyOf(x);img.dataset.k=k;img.src=MEM[k]||placeholder(x);
 if(MEM[k]){img.classList.remove('ld');return;}
 img.classList.add('ld');getPortrait(x,force).then(function(u){if(img.dataset.k!==k)return;img.classList.remove('ld');if(u)img.src=u;});}

function modal(){var m=$('vx-modal');if(m)return m;m=document.createElement('div');m.id='vx-modal';m.innerHTML='<div id="vx-box"></div>';document.body.appendChild(m);
 m.addEventListener('click',function(e){if(e.target===m)m.classList.remove('on');});return m;}
function status(){var c=cfg();if(!c.key)return'OpenAI: ключ не задан (портреты рисуются бесплатным способом)';if(!c.openai)return'OpenAI: выключен';
 if(sess.off)return'OpenAI: лимит или ошибка ключа, сейчас работает бесплатный способ (до перезагрузки страницы)';if(Date.now()<sess.until)return'OpenAI: короткая пауза из-за частых запросов';return'OpenAI: включён';}
function srcLine(x){var m=metaGet()[keyOf(x)];return m&&m.page?'Фото: <a href="'+esc(m.page)+'" target="_blank" rel="noopener" style="color:#e8d9a8">Википедия — '+esc(m.title||'')+'</a>. Лицензия фото указана на странице источника.':'Фото не найдено: показаны инициалы. Можно загрузить своё.';}
function openModal(x,showCfg){cur=x;var m=modal(),box=$('vx-box'),l=x.l,c=cfg();
 box.innerHTML='<img class="big" alt=""><h3>'+esc(l.name)+'</h3><div class="sub">'+esc(l.title)+' · '+esc(x.c)+'</div>'+
  '<div class="sub">'+esc(l.party||'')+(l.born?' · '+esc(l.born)+' — '+esc(l.diedAt||l.death||'?'):'')+'</div>'+(l.bio?'<p>'+esc(l.bio)+'</p>':'')+
  '<div class="row"><button data-a="re">🔄 Найти заново</button><button data-a="up">📁 Загрузить своё</button><button data-a="cf">⚙ Настройки</button><button data-a="x">Закрыть</button></div>'+
  '<input type="file" accept="image/*" id="vx-file" style="display:none">'+
  '<div id="vx-cfg" style="display:'+(showCfg?'block':'none')+'"><label><input type="checkbox" id="vx-gen"'+(c.gen?' checked':'')+'>Если фото в Википедии не найдено, нарисовать ИИ (лица будут вымышленными)</label><label>Ключ OpenAI API (хранится только в этом браузере)<input id="vx-key" type="password" autocomplete="off" placeholder="sk-..." value="'+esc(c.key)+'"></label>'+
  '<label>Модель<input id="vx-model" value="'+esc(c.model)+'"></label><label>Качество<select id="vx-q"><option>low</option><option>medium</option><option>high</option></select></label>'+
  '<label><input type="checkbox" id="vx-on"'+(c.openai?' checked':'')+'>При рисовании сначала OpenAI (если есть ключ), при лимите бесплатный способ</label>'+
  '<div class="row"><button data-a="sv">Сохранить</button><button data-a="cl">Очистить кэш портретов</button></div></div><div class="st" id="vx-src">'+srcLine(x)+'</div><div class="st" id="vx-st">'+esc(status())+'</div>';
 $('vx-q').value=c.quality;setImg(box.querySelector('img.big'),x);m.classList.add('on');
 box.onclick=function(e){var a=e.target.getAttribute&&e.target.getAttribute('data-a');if(!a)return;
  if(a==='x')m.classList.remove('on');
  else if(a==='cf'){var d=$('vx-cfg');d.style.display=d.style.display==='none'?'block':'none';}
  else if(a==='re'){dbDel(keyOf(cur));metaSet(keyOf(cur),null);setImg(box.querySelector('img.big'),cur,true);setTimeout(function(){var e=$('vx-src');if(e)e.innerHTML=srcLine(cur);refresh();},4000);}
  else if(a==='up')$('vx-file').click();
  else if(a==='sv'){saveCfg({gen:$('vx-gen').checked,key:$('vx-key').value.trim(),model:$('vx-model').value.trim()||'gpt-image-2.5-flare',quality:$('vx-q').value,openai:$('vx-on').checked});sess.off=false;sess.until=0;$('vx-st').textContent=status();say('Настройки портретов сохранены');}
  else if(a==='cl'){dbClear().then(function(){MEM={};NEG={};say('Кэш портретов очищен');refresh();});}
};
 $('vx-file').onchange=function(){var f=this.files&&this.files[0];if(!f)return;shrink(f).then(function(b){var k=keyOf(cur);metaSet(k,null);return dbSet(k,b).then(function(){MEM[k]=URL.createObjectURL(b);var e=$('vx-src');if(e)e.innerHTML='Фото загружено вручную.';setImg(box.querySelector('img.big'),cur);refresh();say('Портрет сохранён');});});};}
function copyPrompts(){var L=(window.G&&G.leaders)||{},out=['Нарисуй каждый портрет отдельной картинкой, квадрат 1:1. Файлы сохрани как portraits/<Имя_Фамилия>.jpg или загрузи в игре кнопкой «Загрузить своё».',''];
 Object.keys(L).forEach(function(c){var l=L[c];if(!l||l.vacant||!l.name)return;out.push('portraits/'+String(l.name).replace(/\s+/g,'_')+'.jpg ('+c+'): '+promptOf({c:c,l:l}));});
 var t=out.join('\n');try{navigator.clipboard.writeText(t).then(function(){say('Промпты скопированы ('+(out.length-2)+' лидеров)');},function(){prompt('Скопируйте промпты',t);});}catch(e){window.prompt('Скопируйте промпты',t);}}

/* карточка страны на карте */
var lastTitle='',lastKey='';
function refresh(){
 var card=$('pax-country-card'),t=$('pax-country-title');
 if(card&&t&&card.style.display!=='none'){var name=t.textContent.trim(),x=leaderOf(name),rel=$('pax-country-rel'),box=$('vx-lead');
  if(!x){if(box)box.style.display='none';}
  else{if(!box&&rel){box=document.createElement('div');box.id='vx-lead';box.className='vx-lead';box.innerHTML='<img class="vx-ph" alt=""><div><b></b><small></small></div>';rel.parentNode.insertBefore(box,rel);
    box.onclick=function(){if(box._x)openModal(box._x);};}
   if(box){box.style.display='flex';var key=keyOf(x);box._x=x;box.querySelector('b').textContent=x.l.name;box.querySelector('small').textContent=x.l.title;
    var im=box.querySelector('img');if(im.dataset.k!==key||force0(im))setImg(im,x);}}}
 /* свой лидер в шапке */
 if(window.G&&G.player){var me=leaderOf(G.player),el=$('vx-me'),cn=$('ui-country');
  if(me&&cn&&cn.parentNode&&cn.parentNode.parentNode){if(!el){el=document.createElement('img');el.id='vx-me';el.alt='';el.title='Лидер вашей страны';cn.parentNode.parentNode.insertBefore(el,cn.parentNode);el.onclick=function(){if(el._x)openModal(el._x);};}
   el._x=me;var k2=keyOf(me);if(el.dataset.k!==k2)setImg(el,me);el.title=me.l.name+' — '+me.l.title;}}}
function force0(im){return!im.src;}
setInterval(function(){try{refresh();}catch(e){}},1000);

window.VESTARA_PORTRAITS={get:function(country){var x=leaderOf(country);return x?getPortrait(x):Promise.resolve(null);},open:function(country){var x=leaderOf(country||(window.G&&G.player));if(x)openModal(x);},
 settings:function(){var x=leaderOf(window.G&&G.player);if(x)openModal(x,true);},prompts:copyPrompts};
})();
