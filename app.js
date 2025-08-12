/* PWA Quiz Biblia (RVA) — Lógica del juego */
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e)=>{
  e.preventDefault();
  deferredPrompt = e;
  const btn = document.getElementById('btnInstall');
  btn.hidden = false;
  btn.onclick = async ()=>{
    btn.hidden = true;
    deferredPrompt?.prompt();
    await deferredPrompt?.userChoice;
    deferredPrompt = null;
  };
});

const $ = (sel)=>document.querySelector(sel);
const $$ = (sel)=>document.querySelectorAll(sel);
const show = (sel)=>$(sel).classList.remove('hidden');
const hide = (sel)=>$(sel).classList.add('hidden');

const STATE = {
  diff: null,
  level: 1,
  qIndex: 0,
  current: null,
  selection: null,
  correctCount: 0,
  answered: false,
  seed: null,
};

const LEVEL_COUNTS = { facil: 40, intermedio: 35, dificil: 25 }; // Total 100 niveles
const QUESTIONS_PER_LEVEL = 15;

function requiredCorrect(){
  return Math.floor(QUESTIONS_PER_LEVEL * 0.95); // 14/15
}

const KEY = 'rva_quiz_progress_v1';
function loadProgress(){
  try{ return JSON.parse(localStorage.getItem(KEY)) || {facil:{},intermedio:{},dificil:{}}; }
  catch{ return {facil:{},intermedio:{},dificil:{}}; }
}
function saveProgress(p){ localStorage.setItem(KEY, JSON.stringify(p)); }
const PROGRESS = loadProgress();

function goStart(){
  hide('#screen-levels'); hide('#screen-play'); hide('#screen-result');
  show('#screen-start');
}
function goLevels(diff){
  STATE.diff = diff; STATE.level = 1;
  $('#levelsDiff').textContent = diff[0].toUpperCase()+diff.slice(1);
  buildLevelsGrid(diff);
  hide('#screen-start'); hide('#screen-play'); hide('#screen-result');
  show('#screen-levels');
}
function goPlay(level){
  STATE.level = level; STATE.qIndex = 0; STATE.correctCount = 0; STATE.selection = null; STATE.answered = false;
  STATE.seed = `${STATE.diff}-${level}-${Date.now()}`;
  $('#levelTitle').textContent = `${STATE.diff.toUpperCase()} · Nivel ${level}`;
  $('#progressMini').textContent = '';
  buildQuestionSet();
  renderQuestion();
  hide('#screen-start'); hide('#screen-levels'); hide('#screen-result');
  show('#screen-play');
}
function goResult(passed){
  hide('#screen-play');
  const stars = passed ? '★★★★★' : (STATE.correctCount >= requiredCorrect()-1 ? '★★★★☆' : '★★☆☆☆');
  $('#scoreStars').textContent = stars;
  const pct = Math.round((STATE.correctCount/QUESTIONS_PER_LEVEL)*100);
  $('#scoreLine').textContent = `Aciertos: ${STATE.correctCount}/${QUESTIONS_PER_LEVEL} — ${pct}% (necesitás ${requiredCorrect()} para aprobar)`;
  show('#screen-result');
}

function buildLevelsGrid(diff){
  const grid = $('#levelsGrid');
  grid.innerHTML='';
  const total = LEVEL_COUNTS[diff];
  for(let i=1;i<=total;i++){
    const card = document.createElement('button');
    card.className = 'level';
    const done = PROGRESS[diff][i]?.passed;
    const locked = i>1 && !PROGRESS[diff][i-1]?.passed;
    if(locked) card.classList.add('locked');
    card.disabled = locked;
    card.innerHTML = `<div style="font-weight:800">${i}</div>`+
      (done?`<div class="pill done">✔</div>`: locked? `<div class="pill locked">🔒</div>`:'');
    card.addEventListener('click',()=>goPlay(i));
    grid.appendChild(card);
  }
}

// RNG determinista por nivel
function rng(seed){
  let h = 2166136261 >>> 0;
  for(let i=0;i<seed.length;i++){ h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ()=>{
    h += 0x6D2B79F5;
    let t = Math.imul(h ^ (h>>>15), 1 | h);
    t ^= t + Math.imul(t ^ (t>>>7), 61 | t);
    return ((t ^ (t>>>14))>>>0)/4294967296;
  };
}

let Q_SET = [];
function pickQuestions(diff, count){
  const pool = Q_BANK[diff];
  const r = rng(STATE.seed);
  const idx = [...pool.keys()];
  for(let i=idx.length-1;i>0;i--){ const j = Math.floor(r()*(i+1)); [idx[i],idx[j]]=[idx[j],idx[i]]; }
  return idx.slice(0, Math.min(count, pool.length)).map(i=>({ ...pool[i] }));
}
function buildQuestionSet(){
  Q_SET = pickQuestions(STATE.diff, QUESTIONS_PER_LEVEL);
}

function renderQuestion(){
  const q = Q_SET[STATE.qIndex];
  STATE.current = q;
  $('#questionBox').textContent = `${STATE.qIndex+1}. ${q.q}`;
  $('#optionsBox').innerHTML = '';
  q.options.forEach((opt, i)=>{
    const div = document.createElement('div');
    div.className = 'option';
    div.innerHTML = `<strong>${'ABCD'[i]}.</strong> <span>${opt}</span>`;
    div.addEventListener('click', ()=>selectOption(i, div));
    $('#optionsBox').appendChild(div);
  });
  $('#btnNext').disabled = true;
  updateMiniProgress();
}

function selectOption(i, el){
  if(STATE.answered) return;
  STATE.selection = i;
  $$('.option').forEach(x=>x.classList.remove('selected'));
  el.classList.add('selected');
  $('#btnNext').disabled = false;
}

function updateMiniProgress(){
  $('#progressMini').textContent = `Pregunta ${STATE.qIndex+1}/${QUESTIONS_PER_LEVEL} · Aciertos: ${STATE.correctCount}`;
}

function showToast(msg, kind='ok'){
  const t = $('#toast');
  t.textContent = msg; t.classList.remove('hidden','error','ok');
  t.classList.add(kind==='error'?'error':'ok');
  setTimeout(()=>t.classList.add('hidden'), 1400);
}

function nextQuestion(){
  if(STATE.selection==null) return;
  const correctIdx = STATE.current.correct;
  const chosen = STATE.selection;

  STATE.answered = true;
  $$('.option').forEach((x,idx)=>{
    if(idx===correctIdx) x.classList.add('correct');
    if(idx===chosen && chosen!==correctIdx) x.classList.add('incorrect');
  });

  if(chosen===correctIdx){
    STATE.correctCount++;
    showToast('¡Correcto! ✔', 'ok');
  } else {
    showToast('Respuesta incorrecta ❌', 'error');
  }

  setTimeout(()=>{
    STATE.qIndex++;
    STATE.selection = null; STATE.answered=false;
    if(STATE.qIndex < QUESTIONS_PER_LEVEL){
      renderQuestion();
    } else {
      const passed = STATE.correctCount >= requiredCorrect();
      const diff = STATE.diff; const lvl = STATE.level;
      PROGRESS[diff][lvl] = { passed, score: STATE.correctCount };
      localStorage.setItem(KEY, JSON.stringify(PROGRESS));
      goResult(passed);
    }
  }, 600);
}

document.getElementById('backToStart').addEventListener('click', goStart);
document.getElementById('backToLevels').addEventListener('click', ()=>goLevels(STATE.diff));
document.getElementById('btnNext').addEventListener('click', nextQuestion);
document.getElementById('btnResetLevel').addEventListener('click', ()=>goPlay(STATE.level));
document.getElementById('retryLevel').addEventListener('click', ()=>goPlay(STATE.level));
document.getElementById('nextLevel').addEventListener('click', ()=>{
  const total = LEVEL_COUNTS[STATE.diff];
  const next = Math.min(STATE.level+1, total);
  goPlay(next);
});

document.querySelectorAll('.btn.diff').forEach(b=> b.addEventListener('click', ()=>goLevels(b.dataset.diff)) );

if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('./service-worker.js');
  });
}

goStart();
