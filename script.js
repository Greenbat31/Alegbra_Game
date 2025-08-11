/* Algebra Quest
   - Generates questions by difficulty
   - Per-question timer changes by difficulty
   - Achievements with pop-up + WebAudio sound
   - LocalStorage persists best scores and achievements
*/

// --- Config ---
const config = {
  easy: { time: 30, minScoreToWin: 5 },
  medium: { time: 20, minScoreToWin: 7 },
  hard: { time: 12, minScoreToWin: 10 },
  hidden: { time: 40, minScoreToWin: 3 } // Simple Easy (unlocked)
};

// achievements definitions
const ACHS = [
  { id: 'beat_easy', name: 'Little Baby', descr: 'Beat Easy: reach score goal on Easy' },
  { id: 'beat_medium', name: 'Moderate Master', descr: 'Beat Medium: reach score goal on Medium' },
  { id: 'beat_hard', name: 'Glorious God', descr: 'Beat Hard: reach score goal on Hard' },
  { id: 'lost_on_easy', name: 'Are you even trying?', descr: 'Lose on Easy — unlock Simple Easy mode' },
  { id: 'streak_7', name: 'How are you even doing this???', descr: '7 correct answers in a row' }
];

// --- DOM ---
const startBtn = document.getElementById('startBtn');
const resetBtn = document.getElementById('resetBtn');
const difficultySel = document.getElementById('difficulty');
const questionEl = document.getElementById('question');
const answerInput = document.getElementById('answerInput');
const submitBtn = document.getElementById('submitBtn');
const timerEl = document.getElementById('timer');
const scoreEl = document.getElementById('score');
const streakEl = document.getElementById('streak');
const feedbackEl = document.getElementById('feedback');
const achList = document.getElementById('achList');
const bestEasy = document.getElementById('bestEasy');
const bestMedium = document.getElementById('bestMedium');
const bestHard = document.getElementById('bestHard');
const achPopupContainer = document.getElementById('achPopupContainer');

let gameState = {
  running: false,
  currentAnswer: null,
  timeLeft: 0,
  timerInterval: null,
  score: 0,
  streak: 0,
  totalAsked: 0,
  difficulty: 'easy'
};

// --- Storage helpers ---
function loadJSON(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch { return fallback; }
}
function saveJSON(key, val) { localStorage.setItem(key, JSON.stringify(val)); }

// initial storage setup
let unlockedDiffs = loadJSON('aq_unlockedDiffs', ['easy','medium','hard']);
let achievements = loadJSON('aq_achievements', []);
let bestScores = loadJSON('aq_bestScores', { easy:0, medium:0, hard:0, hidden:0 });

// --- Utils: question generation ---
function randInt(min,max){
  return Math.floor(Math.random()*(max-min+1))+min;
}

function genEasy(){
  // simple arithmetic: a ± b
  const a = randInt(2,20);
  const b = randInt(1,12);
  const op = Math.random() < 0.5 ? '+' : '-';
  const q = `${a} ${op} ${b} = ?`;
  const ans = op === '+' ? a+b : a-b;
  return { q, ans };
}

function genMedium(){
  // single-step linear ax + b = c  (a != 0)
  const a = randInt(1,8);
  const x = randInt(-10,10);
  const b = randInt(-10,10);
  const c = a*x + b;
  const q = `${a}x ${b >= 0 ? '+'+b : b} = ${c}. Solve for x.`;
  const ans = x;
  return { q, ans };
}

function genHard(){
  // two-step linear: ax + b = c, but more negative and larger a; or include fractions occasionally
  const useFraction = Math.random() < 0.2;
  if(!useFraction){
    const a = randInt(2,12);
    const x = randInt(-15,15);
    const b = randInt(-20,20);
    const c = a*x + b;
    const q = `${a}x ${b >= 0 ? '+'+b : b} = ${c}. Solve for x.`;
    return { q, ans: x };
  } else {
    // fraction result: (x/2) + 3 = 7 -> x = 8
    const denom = randInt(2,5);
    const x = randInt(-15,15);
    const shift = randInt(-8,8);
    const c = x/denom + shift;
    // create equation: (1/denom)x + shift = c -> multiply to show nicer display
    const mult = denom;
    const A = 1;
    const q = `${A/denom}x ${shift >= 0 ? '+'+shift : shift} = ${c}. Solve for x.`;
    return { q, ans: x };
  }
}

function generateQuestion(diff){
  if(diff === 'easy') return genEasy();
  if(diff === 'medium') return genMedium();
  if(diff === 'hard') return genHard();
  if(diff === 'hidden') return genEasy();
  return genEasy();
}

// --- Timer / gameplay ---
function startGame(){
  if(gameState.running) return;
  gameState.difficulty = difficultySel.value;
  if(!unlockedDiffs.includes(gameState.difficulty)){
    // in case hidden locked; force to easy
    gameState.difficulty = 'easy';
    difficultySel.value = 'easy';
  }
  gameState.running = true;
  gameState.score = 0;
  gameState.streak = 0;
  gameState.totalAsked = 0;
  scoreEl.textContent = gameState.score;
  streakEl.textContent = gameState.streak;
  feedbackEl.textContent = '';
  nextQuestion();
}

function endGame(msg){
  gameState.running = false;
  clearInterval(gameState.timerInterval);
  timerEl.textContent = '—';
  feedbackEl.textContent = msg ?? 'Game ended.';
  // persist best score
  const diff = gameState.difficulty;
  if(bestScores[diff] === undefined) bestScores[diff] = 0;
  if(gameState.score > (bestScores[diff] || 0)){
    bestScores[diff] = gameState.score;
    saveJSON('aq_bestScores', bestScores);
    renderBestScores();
  }
}

function nextQuestion(){
  gameState.totalAsked++;
  const diff = gameState.difficulty;
  const make = generateQuestion(diff);
  gameState.currentAnswer = make.ans;
  questionEl.textContent = make.q;
  answerInput.value = '';
  answerInput.focus();

  // set timer based on difficulty config
  const timeFor = config[diff]?.time ?? 20;
  gameState.timeLeft = timeFor;
  timerEl.textContent = `${formatTime(gameState.timeLeft)}`;
  clearInterval(gameState.timerInterval);
  gameState.timerInterval = setInterval(() => {
    gameState.timeLeft--;
    timerEl.textContent = `${formatTime(gameState.timeLeft)}`;
    if(gameState.timeLeft <= 0){
      clearInterval(gameState.timerInterval);
      handleWrong('Time ran out!');
    }
  }, 1000);
}

function formatTime(s){
  if(s < 0) s = 0;
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return mm > 0 ? `${mm}:${String(ss).padStart(2,'0')}` : `${ss}s`;
}

function submitAnswer(){
  if(!gameState.running) return;
  const userRaw = answerInput.value.trim();
  if(userRaw === '') return;
  // parse as number
  const userVal = Number(userRaw);
  const correct = Number(gameState.currentAnswer);
  if(!Number.isFinite(userVal)){
    feedbackEl.textContent = 'Type a number!';
    return;
  }
  if(Math.abs(userVal - correct) < 1e-6){
    handleCorrect();
  } else {
    handleWrong('Incorrect');
  }
}

function handleCorrect(){
  clearInterval(gameState.timerInterval);
  gameState.score += 1;
  gameState.streak += 1;
  scoreEl.textContent = gameState.score;
  streakEl.textContent = gameState.streak;
  feedbackEl.textContent = 'Nice! ✅';
  // achievements: streak
  if(gameState.streak === 7) unlockAchievement('streak_7');
  // check if reached win threshold for difficulty
  const target = config[gameState.difficulty]?.minScoreToWin ?? 5;
  if(gameState.score >= target){
    // award achievement based on difficulty
    if(gameState.difficulty === 'easy') unlockAchievement('beat_easy');
    if(gameState.difficulty === 'medium') unlockAchievement('beat_medium');
    if(gameState.difficulty === 'hard') unlockAchievement('beat_hard');
    // end game with a friendly message
    endGame(`You reached the goal for ${capitalize(gameState.difficulty)}!`);
    return;
  }
  // continue
  setTimeout(nextQuestion, 600);
}

function handleWrong(reason){
  clearInterval(gameState.timerInterval);
  timerEl.textContent = '—';
  feedbackEl.textContent = reason === 'Time ran out!' ? 'Time up! ⏰' : 'Nope — try next one.';
  gameState.streak = 0;
  streakEl.textContent = 0;

  // if lost on easy, award unlock
  if(gameState.difficulty === 'easy' && reason !== 'Time ran out!'){
    // mark lost on easy
    unlockAchievement('lost_on_easy');
  }
  // continue or end?
  // For simplicity, end if too many wrongs overall (optional)
  // We'll let player keep going: spawn a new question after a pause
  setTimeout(() => {
    if(gameState.running) nextQuestion();
  }, 900);
}

// --- Achievements UI & sound ---
function renderAchievements(){
  achList.innerHTML = '';
  ACHS.forEach(a=>{
    const li = document.createElement('li');
    li.id = `ach-${a.id}`;
    li.innerHTML = `<div style="flex:1"><strong>${a.name}</strong><div style="font-size:.85rem;color:var(--muted)">${a.descr}</div></div>`;
    if(achievements.includes(a.id)) li.classList.add('achieved');
    achList.appendChild(li);
  });
}

function unlockAchievement(id){
  if(achievements.includes(id)) return;
  achievements.push(id);
  saveJSON('aq_achievements', achievements);
  renderAchievements();
  showAchievementPopup(ACHS.find(a=>a.id===id));
  // if unlocking lost_on_easy, reveal hidden difficulty
  if(id === 'lost_on_easy'){
    if(!unlockedDiffs.includes('hidden')){
      unlockedDiffs.push('hidden');
      saveJSON('aq_unlockedDiffs', unlockedDiffs);
      addHiddenDifficulty();
    }
  }
}

function addHiddenDifficulty(){
  // add Simple Easy mode to select
  const opt = document.createElement('option');
  opt.value = 'hidden';
  opt.textContent = 'Simple Easy (Unlocked)';
  difficultySel.appendChild(opt);
}

// pop-up with sound
function showAchievementPopup(ach){
  if(!ach) return;
  // build popup element
  const div = document.createElement('div');
  div.className = 'ach-popup';
  div.innerHTML = `<div class="icon">🏆</div><div><div style="font-size:1.05rem">${ach.name}</div><div style="font-size:.85rem;opacity:.8">${ach.descr}</div></div>`;
  achPopupContainer.appendChild(div);
  // sound
  playAchievementSound();
  // remove after 3s
  setTimeout(()=> {
    div.style.transition = 'opacity .4s, transform .4s';
    div.style.opacity = '0';
    div.style.transform = 'translateX(-50%) translateY(-10px) scale(.95)';
    setTimeout(()=> div.remove(), 450);
  }, 2800);
}

// WebAudio quick pleasant ding / jingle
function playAchievementSound(){
  try{
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    // small arpeggio
    const notes = [880, 1046.5, 1318.5]; // A5, C6, E6
    let start = now;
    o.connect(g);
    g.connect(ctx.destination);
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(0.12, start + 0.01);
    // schedule freq steps
    notes.forEach((f, i) => {
      o.frequency.setValueAtTime(f, start + i * 0.08);
    });
    o.start(start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
    o.stop(start + 0.36);
  } catch (e) {
    // fall back to tiny click if AudioContext blocked
    console.warn('Audio issue', e);
  }
}

// --- Helpers ---
function capitalize(s){ return s.charAt(0).toUpperCase()+s.slice(1); }
function renderBestScores(){
  bestEasy.textContent = bestScores.easy ?? 0;
  bestMedium.textContent = bestScores.medium ?? 0;
  bestHard.textContent = bestScores.hard ?? 0;
}

// --- Wire events ---
startBtn.addEventListener('click', startGame);
submitBtn.addEventListener('click', submitAnswer);
answerInput.addEventListener('keydown', (e)=>{
  if(e.key === 'Enter') submitAnswer();
});
resetBtn.addEventListener('click', ()=>{
  if(confirm('Reset achievements and best scores?')){
    localStorage.removeItem('aq_achievements');
    localStorage.removeItem('aq_bestScores');
    localStorage.removeItem('aq_unlockedDiffs');
    achievements = [];
    bestScores = { easy:0, medium:0, hard:0, hidden:0 };
    unlockedDiffs = ['easy','medium','hard'];
    // UI
    renderAchievements();
    renderBestScores();
    alert('Reset complete.');
  }
});

// initialize UI on load
(function init(){
  // if hidden was previously unlocked, ensure option exists
  if(unlockedDiffs.includes('hidden')) addHiddenDifficulty();
  renderAchievements();
  renderBestScores();
})();
