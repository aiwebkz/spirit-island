'use strict';
/* ==========================================================================
   Остров Духов — прототип выживания до Великого циклона.
   Чистый JS, без зависимостей. Вся логика — в этом файле.
   ========================================================================== */

// ---------- Конфигурация ----------
const DAY_SECONDS = 22;          // длительность дня при скорости ×1
const FINAL_DAY = 60;
const SEASON_LEN = 10;           // дни: сухой / влажный сезон чередуются
const SAVE_KEY = 'spirit-island-save-v1';

const DIFFICULTY = {
  easy:   { name:'Лёгкая',  storm:0.8, consume:0.9, events:0.8 },
  normal: { name:'Обычная', storm:1.0, consume:1.0, events:1.0 },
  hard:   { name:'Тяжёлая', storm:1.2, consume:1.1, events:1.2 },
};

const STORMS = [
  { day:20, name:'Шторм',            base:12, icon:'🌧️' },
  { day:40, name:'Тайфун',           base:32, icon:'🌀' },
  { day:60, name:'Великий циклон',   base:65, icon:'🌪️' },
];

const RES = {
  food:      { ico:'🍌', name:'Еда' },
  water:     { ico:'💧', name:'Вода' },
  wood:      { ico:'🪵', name:'Дерево' },
  stone:     { ico:'🪨', name:'Камень' },
  incense:   { ico:'🕯️', name:'Подношения' },
  knowledge: { ico:'📜', name:'Знания' },
};

// Профессии. slots(s) — сколько мест доступно (Infinity = без лимита)
const JOBS = {
  gatherer: { ico:'🧺', name:'Собиратель', desc:'+1.4 еды, +0.4 дерева. Свободные жители собирают сами.', slots:()=>Infinity, auto:true },
  fisher:   { ico:'🎣', name:'Рыбак',      desc:'+2.2 еды; каждая лодка +0.5 (до 4 лодок)', slots:()=>Infinity },
  water:    { ico:'🪣', name:'Водонос',    desc:'+2 воды', slots:()=>Infinity },
  wood:     { ico:'🪓', name:'Лесоруб',    desc:'+2 дерева (лесопилка +40%)', slots:()=>Infinity },
  builder:  { ico:'🔨', name:'Строитель',  desc:'1.5 очка стройки в день', slots:()=>Infinity },
  farmer:   { ico:'🌾', name:'Земледелец', desc:'+3.2 еды во влажный сезон, +1.6 в сухой. 3 места на террасу', slots:s=>3*s.b.terrace },
  quarry:   { ico:'⛏️', name:'Каменотёс',  desc:'+1.4 камня. 3 места на каменоломню', slots:s=>3*s.b.quarry },
  priest:   { ico:'🙏', name:'Жрец',       desc:'+0.6 подношений, +0.4 милости духов. 2 места на храм', slots:s=>2*s.b.temple },
  scholar:  { ico:'🧭', name:'Мудрец',     desc:'+0.8 знаний. 2 места на мастерскую', slots:s=>2*s.b.workshop },
};
const JOB_ORDER = ['gatherer','fisher','water','wood','builder','farmer','quarry','priest','scholar'];

// Постройки
const BUILDINGS = {
  hut:       { ico:'🛖', name:'Хижина',          cost:{wood:10},            bp:3,  desc:'+3 места для жителей' },
  well:      { ico:'⛲', name:'Колодец',         cost:{wood:12},    bp:4,  desc:'+4 воды в день' },
  boat:      { ico:'🛶', name:'Лодка',           cost:{wood:14},            bp:4,  desc:'Рыбаки +0.5 еды каждый', max:4 },
  smokehouse:{ ico:'🍖', name:'Коптильня',       cost:{wood:12, stone:4},   bp:4,  desc:'Еда +12%, запас еды +40', max:2 },
  terrace:   { ico:'🌾', name:'Рисовые террасы', cost:{wood:8, stone:8},    bp:6,  desc:'+3 места земледельцам' },
  quarry:    { ico:'⛰️', name:'Каменоломня',     cost:{wood:15},            bp:5,  desc:'+3 места каменотёсам' },
  storehouse:{ ico:'🏚️', name:'Склад',          cost:{wood:20, stone:6},   bp:5,  desc:'+60 к лимиту всех запасов' },
  sawmill:   { ico:'🪚', name:'Лесопилка',       cost:{wood:10, stone:10},  bp:6,  desc:'Дерево +40%', max:1, req:'tools' },
  temple:    { ico:'🛕', name:'Храм',            cost:{wood:15, stone:15},  bp:8,  desc:'+2 места жрецам, милость духов +0.3/день' },
  workshop:  { ico:'🏛️', name:'Мастерская',     cost:{wood:20, stone:10},  bp:7,  desc:'+2 места мудрецам' },
  tower:     { ico:'🗼', name:'Сторожевая вышка', cost:{wood:15, stone:5},   bp:4,  desc:'Защита +2. Показывает силу шторма', max:1, def:2 },
  palisade:  { ico:'🚧', name:'Частокол',        cost:{wood:20},            bp:5,  desc:'Защита от бури +6', def:6 },
  wall:      { ico:'🧱', name:'Каменная стена',  cost:{stone:30},           bp:8,  desc:'Защита от бури +14', def:14, req:'masonry' },
  shelter:   { ico:'🏯', name:'Убежище',         cost:{wood:30, stone:30},  bp:10, desc:'Защита +8, вдвое меньше потерь среди жителей', def:8, max:1, req:'engineering' },
  dam:       { ico:'🌊', name:'Волнорез',        cost:{wood:25, stone:40},  bp:12, desc:'Защита от бури +22', def:22, req:'engineering' },
};
const BUILD_ORDER = ['hut','well','boat','smokehouse','terrace','quarry','storehouse','sawmill','temple','workshop','tower','palisade','wall','shelter','dam'];

// Исследования
const RESEARCH = {
  tools:       { ico:'🔧', name:'Инструменты',        cost:6,  desc:'Дерево и камень +25%. Открывает лесопилку' },
  navigation:  { ico:'⛵', name:'Навигация',          cost:8,  desc:'Лодки дают вдвое больше. Торговцы щедрее' },
  irrigation:  { ico:'💦', name:'Ирригация',          cost:8,  desc:'Террасы в сухой сезон +60%' },
  forecast:    { ico:'🌡️', name:'Предсказание погоды', cost:6,  desc:'Сила бури снижается на 10%' },
  masonry:     { ico:'🧱', name:'Каменщики',          cost:10, desc:'Открывает каменную стену' },
  medicine:    { ico:'🌿', name:'Травничество',       cost:10, desc:'Болезни мягче, рост населения быстрее' },
  rituals:     { ico:'🔥', name:'Ритуалы',            cost:10, desc:'Милость духов растёт в 1.5 раза быстрее' },
  engineering: { ico:'📐', name:'Инженерия',          cost:16, desc:'Открывает волнорез и убежище', req:'masonry' },
};
const RESEARCH_ORDER = ['tools','navigation','irrigation','forecast','masonry','medicine','rituals','engineering'];

// ---------- Состояние ----------
let S = null;          // состояние игры
let speed = 1;
let lastTs = 0;
let activeTab = 'jobs';
let modalOpen = false;
let villagers = [];    // только визуал

function newGame(diffKey){
  return {
    v:1, diff:diffKey, day:1, t:0, // t — доля текущего дня 0..1
    res:{ food:45, water:40, wood:25, stone:0, incense:0, knowledge:0 },
    pop:5, growth:0,
    jobs:{ gatherer:0, fisher:2, water:1, wood:2, builder:0, farmer:0, quarry:0, priest:0, scholar:0 },
    b:{ hut:0, well:0, boat:0, smokehouse:0, terrace:0, quarry:0, storehouse:0, sawmill:0, temple:0, workshop:0, tower:0, palisade:0, wall:0, shelter:0, dam:0 },
    queue:[], research:{}, favor:50, morale:65,
    nextEvent:4, usedEvents:{}, log:[], stormsDone:0,
    stats:{ born:0, lost:0, built:0, events:0 },
    over:false,
  };
}

// ---------- Утилиты ----------
const $ = sel => document.querySelector(sel);
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const rnd = (a,b)=>a+Math.random()*(b-a);
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const fmt = n => (Math.abs(n)>=100? Math.round(n) : Math.round(n*10)/10).toString();
const diff = () => DIFFICULTY[S.diff];
const has = r => !!S.research[r];

function season(day=S.day){ return Math.floor((day-1)/SEASON_LEN)%2===0 ? 'dry' : 'wet'; }
function seasonName(){ return season()==='dry' ? '☀️ Сухой сезон' : '🌧️ Влажный сезон'; }
function cap(r){
  if(r==='knowledge') return 9999;
  let c = 80 + 60*S.b.storehouse;
  if(r==='food') c += 40*S.b.smokehouse;
  if(r==='incense') c = 40 + 20*S.b.storehouse;
  return c;
}
function housing(){ return 6 + 3*S.b.hut; }
function assigned(){ return JOB_ORDER.filter(j=>j!=='gatherer').reduce((a,j)=>a+S.jobs[j],0); }
function idle(){ return Math.max(0, S.pop - assigned()); }
function defense(){ return Object.keys(BUILDINGS).reduce((a,k)=>a+(BUILDINGS[k].def||0)*S.b[k],0); }
function nextStorm(){ return STORMS.find(st=>st.day>=S.day && STORMS.indexOf(st)>=S.stormsDone); }
function stormStrength(st){
  let s = st.base*diff().storm;
  if(has('forecast')) s *= 0.9;
  if(S.favor>=70) s *= 0.85; else if(S.favor<25) s *= 1.15;
  return Math.round(s);
}
function efficiency(){ return 0.6 + 0.6*S.morale/100; } // 0.6 .. 1.2

function log(text, cls=''){
  S.log.unshift({d:S.day, text, cls});
  if(S.log.length>120) S.log.pop();
  if(activeTab==='log') renderPanel();
}
function toast(text){
  const el=$('#toast'); el.textContent=text; el.classList.add('on');
  clearTimeout(toast._t); toast._t=setTimeout(()=>el.classList.remove('on'),2200);
}

// ---------- Экономика ----------
// Суточные изменения ресурсов (для отображения и расчёта)
function dailyRates(){
  const e = efficiency(), J = S.jobs, r = {food:0, water:0, wood:0, stone:0, incense:0, knowledge:0};
  const gather = J.gatherer + idle();
  const toolBonus = has('tools') ? 1.25 : 1;
  const boatBonus = Math.min(S.b.boat,4) * 0.5 * (has('navigation')?2:1);
  r.food += gather*1.4*e;
  r.wood += gather*0.4*e;
  r.food += J.fisher*(2.2+boatBonus)*e;
  const wet = season()==='wet';
  r.food += J.farmer*(wet?3.2:1.6*(has('irrigation')?1.6:1))*e;
  r.food *= 1 + 0.12*S.b.smokehouse;
  r.water += J.water*2*e + 4*S.b.well + 3 + (wet?6:0);
  r.wood += J.wood*2*e*toolBonus*(S.b.sawmill?1.4:1);
  r.stone += J.quarry*1.4*e*toolBonus;
  r.incense += J.priest*0.6*e;
  r.knowledge += J.scholar*0.8*e;
  // потребление
  const c = diff().consume;
  r.food -= S.pop*1.0*c;
  r.water -= S.pop*0.75*c*(wet?0.8:1.15);
  return r;
}
function favorRate(){
  let f = -0.5 + S.jobs.priest*0.4 + S.b.temple*0.3;
  if(has('rituals') && f>0) f*=1.5;
  return f;
}

function tick(dtDays){
  const r = dailyRates();
  for(const k in r){
    S.res[k] = clamp(S.res[k] + r[k]*dtDays, -999, cap(k));
  }
  S.favor = clamp(S.favor + favorRate()*dtDays, 0, 100);

  // стройка
  if(S.queue.length && S.jobs.builder>0){
    const q = S.queue[0];
    q.p += S.jobs.builder*1.5*efficiency()*dtDays;
    if(q.p >= BUILDINGS[q.id].bp){
      S.queue.shift(); S.b[q.id]++; S.stats.built++;
      log(`Построено: <b>${BUILDINGS[q.id].ico} ${BUILDINGS[q.id].name}</b>`, 'good');
      toast(`${BUILDINGS[q.id].ico} ${BUILDINGS[q.id].name} готов`);
      renderPanel();
    }
  }

  S.t += dtDays;
  if(S.t >= 1){ S.t -= 1; endOfDay(); }
}

function endOfDay(){
  // Голод и жажда
  let moraleDelta = 0;
  if(S.res.food < 0){
    moraleDelta -= 8;
    if(Math.random() < 0.35 + Math.min(0.4, -S.res.food/40)) loseVillagers(1, 'от голода');
    S.res.food = 0;
    log('Еды не хватает — люди голодают.', 'bad');
  }
  if(S.res.water < 0){
    moraleDelta -= 10;
    if(Math.random() < 0.45) loseVillagers(1, 'от жажды');
    S.res.water = 0;
    log('Вода закончилась — жажда косит жителей.', 'bad');
  }
  // Настроение стремится к базовому уровню
  const crowd = S.pop > housing() ? -6 : 0;
  const base = 55 + (S.favor-50)*0.2 + crowd;
  S.morale = clamp(S.morale + (base - S.morale)*0.12 + moraleDelta, 0, 100);

  // Рост населения
  if(S.pop < housing() && S.res.food > S.pop*2 && S.res.water > S.pop*1.5 && S.morale >= 45){
    S.growth += 0.34 + (has('medicine')?0.12:0) + (S.morale>75?0.08:0);
    if(S.growth >= 1){
      S.growth = 0; S.pop++; S.stats.born++;
      log('На острове прибавление: новый житель 👶', 'good');
    }
  }

  S.day++;
  if((S.day-1)%SEASON_LEN===0){
    log(season()==='wet' ? 'Пришли дожди: вода прибывает, рис растёт быстрее.' : 'Начался сухой сезон: вода расходуется быстрее.');
  }
  save();

  // Буря?
  const st = STORMS[S.stormsDone];
  if(st && S.day > st.day){ return runStorm(st); }
  if(st && S.day === st.day){ log(`${st.icon} <b>${st.name}</b> обрушится к концу этого дня!`, 'bad'); }

  if(S.pop <= 0) return gameOver(false);

  // События
  if(S.day >= S.nextEvent){
    S.nextEvent = S.day + Math.round(rnd(3,5)/diff().events);
    if(!st || S.day !== st.day) triggerEvent();
  }
  renderAll();
}

function loseVillagers(n, reason){
  n = Math.min(n, S.pop);
  if(n<=0) return;
  S.pop -= n; S.stats.lost += n;
  // снимаем с работ, начиная с менее важных
  let k = n;
  for(const j of ['gatherer','scholar','priest','quarry','farmer','builder','wood','water','fisher']){
    while(k>0 && S.jobs[j]>0 && assigned()>S.pop){ S.jobs[j]--; }
  }
  log(`Погибло жителей ${reason}: ${n}`, 'bad');
}

// ---------- Буря ----------
function runStorm(st){
  const idx = S.stormsDone;
  S.stormsDone++;
  const power = stormStrength(st), def = defense();
  const deficit = Math.max(0, power - def);
  const lines = [];
  let lostPop = 0, lostB = [];
  if(deficit === 0){
    S.morale = clamp(S.morale+12,0,100);
    S.favor = clamp(S.favor+5,0,100);
    lines.push('Укрепления выдержали удар. Ни одной потери!');
  } else {
    // доля погибших зависит от того, насколько буря сильнее защиты
    const final0 = idx === STORMS.length-1;
    const frac = Math.min(0.9, deficit/power) * (final0 ? 0.95 : 0.5);
    lostPop = Math.round(S.pop*frac);
    if(deficit>0 && lostPop===0 && Math.random()<deficit/power) lostPop = 1;
    if(S.b.shelter) lostPop = Math.floor(lostPop/2);
    lostPop = Math.min(lostPop, S.pop);
    const nB = Math.floor(deficit/9);
    const pool = [];
    for(const k in S.b) for(let i=0;i<S.b[k];i++) if(!['shelter','dam'].includes(k)) pool.push(k);
    for(let i=0;i<nB && pool.length;i++){
      const k = pool.splice(Math.floor(Math.random()*pool.length),1)[0];
      S.b[k]--; lostB.push(BUILDINGS[k].ico+' '+BUILDINGS[k].name);
    }
    const lossPct = Math.min(0.6, deficit*0.015);
    for(const r of ['food','wood','water']) S.res[r] = Math.round(S.res[r]*(1-lossPct));
    S.morale = clamp(S.morale - deficit*0.6, 0, 100);
    if(lostPop) loseVillagers(lostPop, `в буре «${st.name}»`);
    lines.push(`Ветер прорвал оборону на ${deficit} ед.`);
    if(lostB.length) lines.push('Разрушено: '+lostB.join(', '));
    lines.push(`Смыто ${Math.round(lossPct*100)}% еды, воды и дерева.`);
    if(lostPop) lines.push(`Погибло жителей: ${lostPop}.`);
    // Жителей больше, чем жилья — часть уходит в джунгли
  }
  log(`${st.icon} ${st.name}: сила ${power}, защита ${def}.`, deficit?'bad':'good');

  const final = idx === STORMS.length-1;
  if(S.pop<=0) return gameOver(false);
  if(final) return gameOver(true, {power, def, lostPop});

  const nextSt = STORMS[S.stormsDone];
  showModal({
    icon: st.icon,
    title: `${st.name} позади`,
    html: `<p>Сила бури: <b>${power}</b>, ваша защита: <b>${def}</b>.</p><ul>${lines.map(l=>`<li>${l}</li>`).join('')}</ul>
      <p>Следующее испытание — <b>${nextSt.icon} ${nextSt.name}</b> на ${nextSt.day}-й день. Ожидаемая сила около <b>${Math.round(nextSt.base*diff().storm)}</b>.</p>`,
    choices:[{ t:'Восстанавливаться', primary:true, act:()=>{} }],
  });
  renderAll();
}

function gameOver(win, info={}){
  S.over = true; speed = 0; save(); localStorage.removeItem(SAVE_KEY);
  renderAll();
  if(win){
    let stars = 1;
    if(S.pop >= 15) stars++;
    if(S.pop >= 20 && info.lostPop===0) stars++;
    showModal({
      icon:'🏝️',
      title:`Остров выстоял! ${'⭐'.repeat(stars)}${'☆'.repeat(3-stars)}`,
      html:`<p>Великий циклон (сила ${info.power}) разбился о вашу защиту (${info.def}). Племя встречает рассвет.</p>
      <ul><li>Жителей: <b>${S.pop}</b></li><li>Родилось: ${S.stats.born}, погибло: ${S.stats.lost}</li>
      <li>Построено зданий: ${S.stats.built}</li><li>Пережито событий: ${S.stats.events}</li>
      <li>Сложность: ${diff().name}</li></ul>
      <p class="sub">⭐⭐ — 15+ жителей. ⭐⭐⭐ — 20+ жителей и без потерь в циклоне.</p>`,
      choices:[{t:'Сыграть ещё раз', primary:true, act:()=>startScreen()}],
    });
  } else {
    showModal({
      icon:'🌫️', title:'Племя исчезло',
      html:`<p>На ${S.day}-й день на острове не осталось ни одного жителя. Духи ждут новых поселенцев.</p>
      <p class="sub">Совет: держите запас еды и воды на 5+ дней и начинайте укрепления заранее.</p>`,
      choices:[{t:'Попробовать снова', primary:true, act:()=>startScreen()}],
    });
  }
}

// ---------- События ----------
const EVENTS = [
  { id:'traders', ico:'⛵', title:'Торговая джонка',
    text:'К берегу пристала джонка с материка. Купцы готовы меняться.',
    choices:[
      { t:'Дерево на камень', sub:'−20 🪵 → +16 🪨 (с Навигацией +24)', can:s=>s.res.wood>=20, act:s=>{s.res.wood-=20; s.res.stone+=has('navigation')?24:16;} },
      { t:'Подношения на знания', sub:'−6 🕯️ → +8 📜', can:s=>s.res.incense>=6, act:s=>{s.res.incense-=6; s.res.knowledge+=8;} },
      { t:'Еда на дерево', sub:'−15 🍌 → +22 🪵', can:s=>s.res.food>=15, act:s=>{s.res.food-=15; s.res.wood+=22;} },
      { t:'Отпустить с миром', act:()=>{} },
    ]},
  { id:'castaways', ico:'🧜', title:'Выжившие после крушения',
    text:'Волны выбросили на берег троих моряков. Они измождены, но готовы работать.',
    choices:[
      { t:'Принять в племя', sub:'+2 жителя, −12 🍌, −8 💧', act:s=>{s.pop+=2; s.res.food-=12; s.res.water-=8; log('Моряки стали частью племени.','good');} },
      { t:'Накормить и отпустить на плоту', sub:'−6 🍌, +6 милости духов', act:s=>{s.res.food-=6; s.favor+=6;} },
      { t:'Прогнать', sub:'−8 настроения', act:s=>{s.morale-=8;} },
    ]},
  { id:'monkeys', ico:'🐒', title:'Набег обезьян',
    text:'Стая макак ворвалась в кладовые и тащит бананы.',
    choices:[
      { t:'Отогнать палками', sub:'Потеряете 25% еды', act:s=>{s.res.food=Math.round(s.res.food*0.75);} },
      { t:'Задобрить подношением', sub:'−4 🕯️, обезьяны уйдут', can:s=>s.res.incense>=4, act:s=>{s.res.incense-=4; s.favor+=2;} },
    ]},
  { id:'sickness', ico:'🤒', title:'Лихорадка',
    text:'Несколько жителей слегли с лихорадкой.',
    choices:[
      { t:'Лечить травами и отдыхом', sub:'−10 🍌, −10 💧, риск потерять жителя', act:s=>{s.res.food-=10; s.res.water-=10; if(Math.random()<(has('medicine')?0.15:0.5)) loseVillagers(1,'от лихорадки');} },
      { t:'Обряд очищения', sub:'−8 🕯️, болезнь отступит', can:s=>s.res.incense>=8, act:s=>{s.res.incense-=8;} },
    ]},
  { id:'whale', ico:'🐋', title:'Кит на отмели',
    text:'Огромный кит выбросился на мель. Старейшины говорят, это знак.',
    choices:[
      { t:'Разделать', sub:'+40 🍌, −8 милости духов', act:s=>{s.res.food+=40; s.favor-=8;} },
      { t:'Столкнуть обратно в море', sub:'+12 милости духов, +5 настроения', act:s=>{s.favor+=12; s.morale+=5;} },
    ]},
  { id:'monk', ico:'🧘', title:'Странствующий монах',
    text:'С гор спустился монах. Он может остаться на пару дней.',
    choices:[
      { t:'Попросить научить', sub:'+8 📜', act:s=>{s.res.knowledge+=8;} },
      { t:'Попросить благословения', sub:'+12 милости духов', act:s=>{s.favor+=12;} },
    ]},
  { id:'festival', ico:'🎉', title:'Праздник урожая',
    text:'Жители просят устроить праздник с танцами у костра.',
    choices:[
      { t:'Устроить праздник', sub:'−18 🍌, +20 настроения, +4 милости', can:s=>s.res.food>=18, act:s=>{s.res.food-=18; s.morale+=20; s.favor+=4;} },
      { t:'Не время веселиться', sub:'−6 настроения', act:s=>{s.morale-=6;} },
    ]},
  { id:'ruins', ico:'🗿', title:'Древние руины',
    text:'Лесорубы нашли в джунглях заросший храм предков.',
    choices:[
      { t:'Разобрать на камень', sub:'+20 🪨, −6 милости духов', act:s=>{s.res.stone+=20; s.favor-=6;} },
      { t:'Изучить надписи', sub:'+10 📜', act:s=>{s.res.knowledge+=10;} },
    ]},
  { id:'drought', ico:'🔥', title:'Зной', cond:s=>season()==='dry',
    text:'Солнце палит нещадно, ручьи пересыхают.',
    choices:[
      { t:'Экономить воду', sub:'−15 💧, −5 настроения', act:s=>{s.res.water-=15; s.morale-=5;} },
      { t:'Молить духов о дожде', sub:'−6 🕯️, +15 💧', can:s=>s.res.incense>=6, act:s=>{s.res.incense-=6; s.res.water+=15;} },
    ]},
  { id:'rain', ico:'🌈', title:'Внезапный ливень',
    text:'Тёплый ливень наполнил все сосуды и корыта.',
    choices:[{ t:'Чудесно!', sub:'+20 💧', act:s=>{s.res.water+=20;} }]},
  { id:'quake', ico:'🌋', title:'Подземный толчок', cond:s=>Object.values(s.b).some(v=>v>0),
    text:'Вулкан на севере острова заворчал. Земля дрогнула.',
    choices:[
      { t:'Укреплять дома', sub:'−12 🪵, всё уцелеет', can:s=>s.res.wood>=12, act:s=>{s.res.wood-=12;} },
      { t:'Положиться на удачу', sub:'Может разрушиться постройка', act:s=>{ if(Math.random()<0.5){ const ks=Object.keys(s.b).filter(k=>s.b[k]>0 && k!=='dam'); if(ks.length){const k=pick(ks); s.b[k]--; log(`Толчок разрушил: ${BUILDINGS[k].name}`,'bad');} } } },
    ]},
  { id:'pearls', ico:'🦪', title:'Жемчужная отмель',
    text:'Ныряльщики нашли отмель с жемчугом. Его можно выгодно обменять.',
    choices:[
      { t:'Обменять на камень', sub:'+18 🪨', act:s=>{s.res.stone+=18;} },
      { t:'Обменять на дерево', sub:'+25 🪵', act:s=>{s.res.wood+=25;} },
      { t:'Подарить храму', sub:'+8 🕯️', act:s=>{s.res.incense+=8;} },
    ]},
  { id:'quarrel', ico:'😤', title:'Ссора рыбаков',
    text:'Две семьи спорят из-за лучшего места для лова.',
    choices:[
      { t:'Рассудить по справедливости', sub:'+8 настроения', act:s=>{s.morale+=8;} },
      { t:'Отдать место старшей семье', sub:'+15 🍌, −8 настроения', act:s=>{s.res.food+=15; s.morale-=8;} },
    ]},
  { id:'pirates', ico:'🏴‍☠️', title:'Пираты на горизонте', cond:s=>s.day>=25,
    text:'Пиратская прау идёт к острову. Они требуют дань.',
    choices:[
      { t:'Заплатить дань', sub:'−25 🍌, −15 🪵', act:s=>{s.res.food-=25; s.res.wood-=15;} },
      { t:'Встретить на стенах', sub:'Нужна защита 12+, иначе потери', act:s=>{ if(defense()>=12){ s.morale+=10; log('Пираты отступили, увидев укрепления!','good'); } else { s.res.food=Math.round(s.res.food*0.6); loseVillagers(1,'в стычке с пиратами'); } } },
    ]},
  { id:'spirit', ico:'👻', title:'Гнев духов', cond:s=>s.favor<30,
    text:'Ночью над рифом видели огни. Духи недовольны пренебрежением.',
    choices:[
      { t:'Принести богатое подношение', sub:'−10 🕯️, +15 милости', can:s=>s.res.incense>=10, act:s=>{s.res.incense-=10; s.favor+=15;} },
      { t:'Не обращать внимания', sub:'−20 настроения, буря будет сильнее', act:s=>{s.morale-=20; s.favor-=5;} },
    ]},
  { id:'birds', ico:'🦅', title:'Птицы летят на юг', cond:s=>s.day>=30,
    text:'Огромные стаи птиц покидают остров. Старики шепчут о большой буре.',
    choices:[{ t:'Нужно готовиться', sub:'+6 📜, +5 настроения', act:s=>{s.res.knowledge+=6; s.morale+=5;} }]},
  { id:'turtles', ico:'🐢', title:'Черепахи откладывают яйца', cond:s=>season()==='wet',
    text:'Сотни черепах вышли на пляж.',
    choices:[
      { t:'Собрать яйца', sub:'+25 🍌, −5 милости', act:s=>{s.res.food+=25; s.favor-=5;} },
      { t:'Охранять кладки', sub:'+8 милости, +4 настроения', act:s=>{s.favor+=8; s.morale+=4;} },
    ]},
  { id:'children', ico:'🧒', title:'Дети хотят учиться', cond:s=>s.b.workshop>0,
    text:'Дети тянутся в мастерскую к мудрецам.',
    choices:[
      { t:'Открыть школу', sub:'−10 🍌, +12 📜', act:s=>{s.res.food-=10; s.res.knowledge+=12;} },
      { t:'Пусть помогают по хозяйству', sub:'+12 🪵', act:s=>{s.res.wood+=12;} },
    ]},
];

function triggerEvent(){
  const pool = EVENTS.filter(e=>(!e.cond || e.cond(S)) && (S.usedEvents[e.id]||0) < 2);
  // реже повторяем недавние
  const fresh = pool.filter(e=>!S.usedEvents[e.id]);
  const ev = pick(fresh.length && Math.random()<0.75 ? fresh : pool);
  if(!ev) return;
  S.usedEvents[ev.id] = (S.usedEvents[ev.id]||0)+1;
  S.stats.events++;
  showModal({
    icon:ev.ico, title:ev.title, html:`<p>${ev.text}</p>`,
    choices: ev.choices.map(c=>({ t:c.t, sub:c.sub, disabled: c.can && !c.can(S), act:()=>{ c.act(S); normalize(); log(`${ev.ico} ${ev.title}: ${c.t}`); } })),
  });
}
function normalize(){
  for(const k in S.res) S.res[k] = clamp(S.res[k], -50, cap(k));
  S.favor = clamp(S.favor,0,100); S.morale = clamp(S.morale,0,100);
}

// ---------- Действия игрока ----------
function changeJob(j, d){
  if(d>0){
    if(idle()<=0) return toast('Нет свободных жителей');
    if(S.jobs[j] >= JOBS[j].slots(S)) return toast('Нет свободных мест — нужна постройка');
  } else if(S.jobs[j]<=0) return;
  S.jobs[j]+=d; renderAll();
}
function canAfford(cost){ return Object.keys(cost).every(r=>S.res[r]>=cost[r]); }
function queueBuild(id){
  const B = BUILDINGS[id];
  if(B.req && !has(B.req)) return;
  const inQ = S.queue.filter(q=>q.id===id).length;
  if(B.max && S.b[id]+inQ >= B.max) return toast('Достигнут максимум');
  if(!canAfford(B.cost)) return toast('Не хватает ресурсов');
  for(const r in B.cost) S.res[r]-=B.cost[r];
  S.queue.push({id, p:0});
  if(S.jobs.builder===0) toast('Назначьте строителей во вкладке «Жители»');
  log(`Заложено: ${B.ico} ${B.name}`);
  renderAll();
}
function cancelBuild(i){
  const q = S.queue[i]; if(!q) return;
  const B = BUILDINGS[q.id];
  for(const r in B.cost) S.res[r] = Math.min(cap(r), S.res[r]+Math.floor(B.cost[r]*(q.p>0?0.5:1)));
  S.queue.splice(i,1); renderAll();
}
function doResearch(id){
  const R = RESEARCH[id];
  if(has(id) || (R.req && !has(R.req))) return;
  if(S.res.knowledge < R.cost) return toast('Не хватает знаний');
  S.res.knowledge -= R.cost; S.research[id]=true;
  log(`Открыто знание: <b>${R.ico} ${R.name}</b>`, 'good');
  renderAll();
}

// ---------- Цели по главам ----------
function chapterGoals(){
  const ch = S.stormsDone;
  if(ch===0) return { title:'Глава 1. Высадка', goals:[
    ['Построить 2 хижины', S.b.hut>=2],
    ['Построить колодец', S.b.well>=1],
    ['Построить лодку', S.b.boat>=1],
    ['Защита 12+ к шторму (частокол)', defense()>=stormStrength(STORMS[0])],
    ['Запас еды 40+', S.res.food>=40],
  ], hint:'Назначьте 1–2 строителей. Частокол строится из дерева — он спасёт от первого шторма.'};
  if(ch===1) return { title:'Глава 2. Корни', goals:[
    ['Построить храм', S.b.temple>=1],
    ['Построить мастерскую', S.b.workshop>=1],
    ['Каменоломня и 3 каменотёса', S.b.quarry>=1 && S.jobs.quarry>=3],
    ['Открыть 3 знания', Object.keys(S.research).length>=3],
    ['Население 14+', S.pop>=14],
    [`Защита ${stormStrength(STORMS[1])}+ к тайфуну`, defense()>=stormStrength(STORMS[1])],
  ], hint:'Мудрецы дают знания: «Каменщики» откроют стены. Милость духов выше 70 ослабляет бурю на 15%.'};
  return { title:'Глава 3. Перед циклоном', goals:[
    ['Открыть Инженерию', has('engineering')],
    ['Построить волнорез', S.b.dam>=1],
    ['Построить убежище', S.b.shelter>=1],
    ['Население 20+', S.pop>=20],
    [`Защита ${stormStrength(STORMS[2])}+ к циклону`, defense()>=stormStrength(STORMS[2])],
  ], hint:'Убежище вдвое снижает потери. Держите милость духов высокой — циклон станет слабее.'};
}

// ---------- Рендер ----------
function renderTop(){
  const r = dailyRates();
  $('#resources').innerHTML = Object.keys(RES).map(k=>{
    const v = S.res[k], rate = r[k], c = cap(k);
    const cls = rate<-0.05?'neg':rate>0.05?'pos':'';
    return `<div class="res ${v>=c&&k!=='knowledge'?'full':''}" title="${RES[k].name}${k!=='knowledge'?` (лимит ${c})`:''}">
      <span>${RES[k].ico}</span><b>${Math.floor(v)}</b><span class="rate ${cls}">${rate>=0?'+':''}${fmt(rate)}/д</span></div>`;
  }).join('');
  $('#dayLabel').textContent = `День ${Math.min(S.day,FINAL_DAY)} / ${FINAL_DAY}`;
  $('#seasonLabel').textContent = seasonName();
  document.querySelectorAll('.speed button').forEach(b=>b.classList.toggle('on', +b.dataset.speed===speed));
}

function renderMeters(){
  const st = STORMS[S.stormsDone];
  const def = defense();
  const meter = (lbl, val, max, cls, extra='') => `<div class="meter"><div class="lbl"><span>${lbl}</span><b>${val}</b></div><div class="bar"><i class="${cls}" style="width:${clamp(100*val/max,0,100)}%"></i></div>${extra}</div>`;
  const favCls = S.favor>=70?'good':S.favor<25?'bad':'';
  const morCls = S.morale>=60?'good':S.morale<35?'bad':'';
  $('#meters').innerHTML =
    meter(`👥 Жители (жильё ${housing()})`, S.pop, Math.max(housing(),S.pop), S.pop>housing()?'bad':'good') +
    meter('😊 Настроение', Math.round(S.morale), 100, morCls) +
    meter('✨ Милость духов', Math.round(S.favor), 100, favCls);
  if(st){
    const power = stormStrength(st), daysLeft = st.day - S.day;
    const ok = def >= power;
    const banner = $('#stormBanner');
    banner.className = ok?'':'danger';
    const showPower = S.b.tower || has('forecast');
    banner.innerHTML = `${st.icon} <b>${st.name}</b> через ${daysLeft<=0?'считанные часы':daysLeft+' дн.'} · сила ${showPower?power:'~'+Math.round(st.base*diff().storm)} · защита 🛡️ <b>${def}</b> ${ok?'✅':'⚠️'}`;
  }
}

function renderObjectives(){
  const g = chapterGoals();
  $('#objectives').innerHTML = `<h3>${g.title}</h3>` +
    g.goals.map(([t,d])=>`<div class="goal ${d?'done':''}">${d?'✅':'⬜'} ${t}</div>`).join('') +
    `<div class="hint">💡 ${g.hint}</div>`;
}

function costHtml(cost){
  return '<span class="cost">'+Object.keys(cost).map(r=>`<span class="${S.res[r]<cost[r]?'lack':''}">${RES[r].ico}${cost[r]}</span>`).join('')+'</span>';
}

function renderPanel(){
  const P = $('#panel');
  if(activeTab==='jobs'){
    let h = `<div class="idle"><span>Свободных жителей: <b>${idle()}</b> (собирают еду)</span><span>Всего: <b>${S.pop}</b></span></div>`;
    for(const j of JOB_ORDER){
      if(j==='gatherer') continue;
      const J = JOBS[j], slots = J.slots(S);
      if(slots===0 && S.jobs[j]===0){
        h += `<div class="row" style="opacity:.45"><div class="ico">${J.ico}</div><div class="info"><div class="name">${J.name}</div><div class="desc">${J.desc}</div></div><div class="lockt">нужна постройка</div></div>`;
        continue;
      }
      h += `<div class="row"><div class="ico">${J.ico}</div><div class="info"><div class="name">${J.name}</div><div class="desc">${J.desc}</div></div>
        <button class="btn sm" data-job="${j}" data-d="-1">−</button>
        <div class="cnt">${S.jobs[j]}${slots!==Infinity?'/'+slots:''}</div>
        <button class="btn sm" data-job="${j}" data-d="1">+</button></div>`;
    }
    P.innerHTML = h;
  } else if(activeTab==='build'){
    let h = '';
    if(S.queue.length){
      h += `<div class="queue"><div class="sub" style="margin:0 0 4px">Очередь стройки · строителей: <b>${S.jobs.builder}</b>${S.jobs.builder?'':' ⚠️ назначьте во вкладке «Жители»'}</div>`;
      S.queue.forEach((q,i)=>{ const B=BUILDINGS[q.id]; h += `<div class="q">${B.ico} ${B.name}<div class="bar"><i style="width:${100*q.p/B.bp}%"></i></div><button class="btn" data-cancel="${i}" title="Отменить">✕</button></div>`; });
      h += '</div>';
    }
    for(const id of BUILD_ORDER){
      const B = BUILDINGS[id];
      const locked = B.req && !has(B.req);
      const inQ = S.queue.filter(q=>q.id===id).length;
      const maxed = B.max && S.b[id]+inQ >= B.max;
      h += `<div class="row" ${locked?'style="opacity:.45"':''}><div class="ico">${B.ico}</div><div class="info">
        <div class="name">${B.name} <span class="desc">×${S.b[id]}${B.max?' / '+B.max:''}</span></div>
        <div class="desc">${B.desc} · ⏱${B.bp}</div>${costHtml(B.cost)}</div>
        ${locked?`<div class="lockt">нужно: ${RESEARCH[B.req].name}</div>`:`<button class="btn ${canAfford(B.cost)&&!maxed?'primary':''}" data-build="${id}" ${maxed||!canAfford(B.cost)?'disabled':''}>${maxed?'макс':'Строить'}</button>`}</div>`;
    }
    P.innerHTML = h;
  } else if(activeTab==='research'){
    let h = `<div class="sub">Знания дают мудрецы в мастерской, монахи и находки. Сейчас: <b>📜 ${Math.floor(S.res.knowledge)}</b></div>`;
    for(const id of RESEARCH_ORDER){
      const R = RESEARCH[id], done = has(id), locked = R.req && !has(R.req);
      h += `<div class="row" ${locked?'style="opacity:.45"':''}><div class="ico">${R.ico}</div><div class="info"><div class="name">${R.name}</div><div class="desc">${R.desc}</div></div>
        ${done?'<div class="lockt" style="color:var(--good)">изучено ✓</div>': locked?`<div class="lockt">нужно: ${RESEARCH[R.req].name}</div>` :
        `<button class="btn ${S.res.knowledge>=R.cost?'primary':''}" data-research="${id}" ${S.res.knowledge<R.cost?'disabled':''}>📜 ${R.cost}</button>`}</div>`;
    }
    P.innerHTML = h;
  } else {
    P.innerHTML = '<div class="log">'+(S.log.map(l=>`<p class="${l.cls}">День ${l.d}: ${l.text}</p>`).join('')||'<p>Пока тихо…</p>')+'</div>';
  }
}

let lastPanelRender = 0;
function renderAll(){ renderTop(); renderMeters(); renderObjectives(); renderPanel(); }

// ---------- Модальные окна ----------
function showModal({icon, title, html, choices}){
  modalOpen = true;
  const box = $('#modalBox');
  box.innerHTML = `${icon?`<div class="big">${icon}</div>`:''}<h2>${title}</h2>${html}<div class="choices"></div>`;
  const wrap = box.querySelector('.choices');
  choices.forEach(c=>{
    const b = document.createElement('button');
    b.className = 'btn' + (c.primary?' primary':'');
    b.innerHTML = `${c.t}${c.sub?`<small>${c.sub}</small>`:''}`;
    if(c.disabled) b.disabled = true;
    b.onclick = ()=>{ closeModal(); c.act && c.act(); renderAll(); };
    wrap.appendChild(b);
  });
  $('#modal').classList.remove('hidden');
}
function closeModal(){ modalOpen=false; $('#modal').classList.add('hidden'); }

function startScreen(){
  const saved = localStorage.getItem(SAVE_KEY);
  let chosen = 'normal';
  showModal({
    icon:'🌴', title:'Остров Духов',
    html:`<p>Ваше племя высадилось на тропическом острове. Старейшины предупреждают: через <b>60 дней</b> придёт <b>Великий циклон</b>, а до него — шторм и тайфун.</p>
    <ul><li>Распределяйте жителей по работам: еда, вода, дерево, камень.</li>
    <li>Стройте жильё, храм, мастерскую и укрепления.</li>
    <li>Решайте судьбу племени в случайных событиях.</li>
    <li>Держите <b>защиту ≥ силы бури</b>, иначе потеряете людей и постройки.</li></ul>
    <p class="sub">Партия ≈ 30–40 минут на скорости ×1. Пауза — пробел. Прогресс сохраняется автоматически.</p>
    <div class="diff">${Object.keys(DIFFICULTY).map(k=>`<button data-diff="${k}" class="${k==='normal'?'on':''}">${DIFFICULTY[k].name}</button>`).join('')}</div>`,
    choices:[
      ...(saved?[{t:'Продолжить сохранённую игру', primary:true, act:()=>{ S=JSON.parse(saved); speed=1; renderAll(); }}]:[]),
      {t:'Новая игра', primary:!saved, act:()=>{ S=newGame(chosen); speed=1; log('Племя высадилось на берег. Нужно обустроиться до первого шторма.'); renderAll(); }},
    ],
  });
  document.querySelectorAll('.diff button').forEach(b=>b.onclick=()=>{
    chosen=b.dataset.diff; document.querySelectorAll('.diff button').forEach(x=>x.classList.toggle('on',x===b));
  });
  if(!S){ S=newGame('normal'); }
  speed = 0;
}

function save(){ if(!S.over) try{ localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }catch(e){} }

// ---------- Отрисовка острова ----------
const cv = $('#island'), cx = cv.getContext('2d');
const W = cv.width, H = cv.height;
const SLOTS = [];
(function makeSlots(){
  // точки на острове (эллипс), от центра к краям
  for(let ring=0; ring<5; ring++){
    const n = 6 + ring*5;
    for(let i=0;i<n;i++){
      const a = i/n*Math.PI*2 + ring*0.4;
      const rx = 40 + ring*48, ry = 22 + ring*27;
      SLOTS.push([W/2 + Math.cos(a)*rx, H/2+10 + Math.sin(a)*ry]);
    }
  }
})();
const PALMS = Array.from({length:14},(_,i)=>{ const a=i/14*Math.PI*2+0.2; return [W/2+Math.cos(a)*rnd(255,275), H/2+10+Math.sin(a)*rnd(145,160)]; });
let raindrops = Array.from({length:120},()=>[Math.random()*W, Math.random()*H, rnd(6,12)]);
let waveT = 0;

function drawIsland(dt){
  waveT += dt;
  const st = STORMS[S.stormsDone];
  const stormy = st && S.day===st.day;
  const hour = S.t; // 0..1
  // море
  const sea = cx.createLinearGradient(0,0,0,H);
  sea.addColorStop(0, stormy?'#21404d':'#2a8db0'); sea.addColorStop(1, stormy?'#122a33':'#145e7a');
  cx.fillStyle = sea; cx.fillRect(0,0,W,H);
  // волны
  cx.strokeStyle = 'rgba(255,255,255,'+(stormy?0.35:0.15)+')'; cx.lineWidth=2;
  for(let y=20;y<H;y+=34){
    cx.beginPath();
    for(let x=0;x<=W;x+=10){ const yy = y + Math.sin(x/40 + waveT*(stormy?4:1.5) + y)*(stormy?6:3); x?cx.lineTo(x,yy):cx.moveTo(x,yy); }
    cx.stroke();
  }
  // остров
  cx.fillStyle = '#e9d29a';
  cx.beginPath(); cx.ellipse(W/2, H/2+10, 290, 170, 0, 0, Math.PI*2); cx.fill();
  cx.fillStyle = '#4f9a4a';
  cx.beginPath(); cx.ellipse(W/2, H/2+10, 262, 148, 0, 0, Math.PI*2); cx.fill();
  cx.fillStyle = 'rgba(30,80,40,.35)';
  cx.beginPath(); cx.ellipse(W/2+40, H/2-20, 120, 60, 0.3, 0, Math.PI*2); cx.fill();
  // вулкан на севере
  cx.font = '34px serif'; cx.textAlign='center'; cx.textBaseline='middle';
  cx.fillText('🌋', W/2+150, H/2-95);
  PALMS.forEach(([x,y],i)=>{ cx.save(); cx.translate(x,y); cx.rotate(Math.sin(waveT*(stormy?3:1)+i)*(stormy?0.25:0.05)); cx.font='24px serif'; cx.fillText('🌴',0,0); cx.restore(); });
  // костёр в центре
  cx.font='22px serif'; cx.fillText('🔥', W/2, H/2+10);
  // постройки
  let si = 0;
  cx.font = '24px serif';
  for(const id of BUILD_ORDER){
    for(let i=0;i<S.b[id];i++){ const p = SLOTS[(si++)%SLOTS.length]; cx.fillText(BUILDINGS[id].ico, p[0], p[1]); }
  }
  // стройплощадки
  S.queue.forEach(()=>{ const p=SLOTS[(si++)%SLOTS.length]; cx.globalAlpha=0.5+0.3*Math.sin(waveT*4); cx.fillText('🏗️',p[0],p[1]); cx.globalAlpha=1; });
  // жители
  while(villagers.length < S.pop) villagers.push({x:W/2+rnd(-60,60), y:H/2+rnd(-30,40), tx:W/2, ty:H/2, sp:rnd(18,30)});
  villagers.length = Math.max(0,S.pop);
  cx.fillStyle = '#ffe9c7';
  villagers.forEach(v=>{
    const dx=v.tx-v.x, dy=v.ty-v.y, d=Math.hypot(dx,dy);
    if(d<3){ const a=Math.random()*Math.PI*2, r=Math.random(); v.tx=W/2+Math.cos(a)*230*r; v.ty=H/2+10+Math.sin(a)*125*r; }
    else { v.x += dx/d*v.sp*dt*(speed||0); v.y += dy/d*v.sp*dt*(speed||0); }
    cx.beginPath(); cx.arc(v.x, v.y, 3.2, 0, Math.PI*2); cx.fill();
  });
  // дождь
  if(season()==='wet' || stormy){
    cx.strokeStyle='rgba(200,230,255,.45)'; cx.lineWidth=1;
    raindrops.forEach(r=>{ cx.beginPath(); cx.moveTo(r[0],r[1]); cx.lineTo(r[0]-(stormy?6:2), r[1]+r[2]); cx.stroke();
      r[1]+= (stormy?520:300)*dt; r[0]-= (stormy?120:20)*dt; if(r[1]>H){r[1]=-10; r[0]=Math.random()*W+40;} });
  }
  // ночь: затемнение по времени суток
  const night = Math.max(0, Math.cos(hour*Math.PI*2))*0.0 + Math.max(0, -Math.sin((hour-0.25)*Math.PI*2))*0.45;
  if(night>0.01){ cx.fillStyle=`rgba(5,10,35,${night})`; cx.fillRect(0,0,W,H); }
  if(stormy){ cx.fillStyle='rgba(20,30,40,.25)'; cx.fillRect(0,0,W,H); }
}

// ---------- Главный цикл ----------
function loop(ts){
  const dt = Math.min(0.1, (ts-lastTs)/1000 || 0); lastTs = ts;
  if(S && !S.over && !modalOpen && speed>0){
    tick(dt*speed/DAY_SECONDS);
    // лёгкий рендер верхней панели ~5 раз в секунду
    if(ts - lastPanelRender > 200){ lastPanelRender = ts; renderTop(); renderMeters(); if(activeTab==='build') updateQueueBars(); }
  }
  if(S) drawIsland(dt);
  requestAnimationFrame(loop);
}
function updateQueueBars(){
  document.querySelectorAll('.queue .q .bar i').forEach((el,i)=>{ const q=S.queue[i]; if(q) el.style.width = (100*q.p/BUILDINGS[q.id].bp)+'%'; });
}

// ---------- Ввод ----------
document.addEventListener('click', e=>{
  const t = e.target.closest('button'); if(!t) return;
  if(t.dataset.speed!==undefined){ if(!S.over){ speed=+t.dataset.speed; renderTop(); } }
  else if(t.dataset.tab){ activeTab=t.dataset.tab; document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('active',b===t)); renderPanel(); }
  else if(t.dataset.job){ changeJob(t.dataset.job, +t.dataset.d); }
  else if(t.dataset.build){ queueBuild(t.dataset.build); }
  else if(t.dataset.cancel!==undefined){ cancelBuild(+t.dataset.cancel); }
  else if(t.dataset.research){ doResearch(t.dataset.research); }
});
document.addEventListener('keydown', e=>{
  if(modalOpen || !S || S.over) return;
  if(e.code==='Space'){ e.preventDefault(); speed = speed?0:1; renderTop(); }
  if(e.key==='1') speed=1; if(e.key==='2') speed=2; if(e.key==='3') speed=4;
  renderTop();
});
// Обновляем панели (доступность кнопок) раз в секунду
setInterval(()=>{ if(S && !modalOpen && activeTab!=='log') renderPanel(); renderObjectives && S && renderObjectives(); }, 1000);

startScreen();
renderAll();
requestAnimationFrame(loop);
