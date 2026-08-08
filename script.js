const $ = s => document.querySelector(s);
const starterTasks = ['Take a 20-minute walk','Clear your email inbox','Read 10 pages','Tidy your desk for 10 minutes'];
const stored = JSON.parse(localStorage.getItem('pushArcadeState') || 'null');
const wasUntouchedDemo = stored && !stored.version && stored.wins === 0 && stored.tasks?.length === 4 && starterTasks.every(x => stored.tasks.some(t => t.text === x));
let state = (!stored || wasUntouchedDemo) ? {version:2,tasks:[],activeId:null,wins:0,coins:0,clawPlays:0,prizeCoins:0,hatCollection:{},streak:0,lastWin:null,sound:true,setupComplete:false} : {...stored,version:2,prizeCoins:stored.prizeCoins||0,clawPlays:stored.clawPlays||0,hatCollection:stored.hatCollection||{},setupComplete:stored.tasks?.some(t=>!t.done) || stored.setupComplete};
let coinEls=[], musicTimer=null, audioCtx=null, musicStep=0, clawSessionActive=false, clawBusy=false, heldEgg=null, clawX=50;
const hats=[
  {id:'cap',name:'Arcade Cap',icon:'🧢',rarity:'common'},{id:'cowboy',name:'Cowboy Hat',icon:'🤠',rarity:'common'},{id:'party',name:'Party Hat',icon:'🥳',rarity:'common'},{id:'sailor',name:'Sailor Cap',icon:'⛵',rarity:'common'},
  {id:'sunhat',name:'Sun Hat',icon:'👒',rarity:'common'},{id:'graduate',name:'Graduate Cap',icon:'🎓',rarity:'common'},{id:'hardhat',name:'Hard Hat',icon:'⛑️',rarity:'common'},{id:'chef',name:'Chef Hat',icon:'👨‍🍳',rarity:'common'},
  {id:'tophat',name:'Top Hat',icon:'🎩',rarity:'rare'},{id:'wizard',name:'Wizard Hat',icon:'🧙',rarity:'rare'},{id:'detective',name:'Detective',icon:'🕵️',rarity:'rare'},
  {id:'pirate',name:'Pirate Hat',icon:'🏴‍☠️',rarity:'rare'},{id:'ninja',name:'Ninja Hood',icon:'🥷',rarity:'rare'},{id:'jester',name:'Jester Cap',icon:'🤡',rarity:'rare'},
  {id:'crown',name:'Royal Crown',icon:'👑',rarity:'epic'},{id:'viking',name:'Viking Helm',icon:'⚔️',rarity:'epic'},{id:'space',name:'Space Helmet',icon:'👨‍🚀',rarity:'epic'},
  {id:'samurai',name:'Samurai Helm',icon:'🗡️',rarity:'epic'},{id:'ice',name:'Ice Crown',icon:'❄️',rarity:'epic'},{id:'demon',name:'Demon Horns',icon:'👹',rarity:'epic'},
  {id:'dragon',name:'Dragon Crown',icon:'🐲',rarity:'legendary'},{id:'galaxy',name:'Galaxy Halo',icon:'🌌',rarity:'legendary'},{id:'phoenix',name:'Phoenix Crown',icon:'🔥',rarity:'legendary'},{id:'celestial',name:'Celestial Halo',icon:'🌠',rarity:'legendary'}
];
const rarityColors={common:'#bababa',rare:'#4fa8ff',epic:'#d868ff',legendary:'#ffb833'};
const PACK_PRICE=5;

function save(){localStorage.setItem('pushArcadeState',JSON.stringify(state))}
function pending(){return state.tasks.filter(t=>!t.done)}
function active(){return state.tasks.find(t=>t.id===state.activeId&&!t.done)}
function pickRandom(exclude){const options=pending().filter(t=>t.id!==exclude),pool=options.length?options:pending();state.activeId=pool[Math.floor(Math.random()*pool.length)]?.id||null;save();render()}
function escapeHtml(s){const d=document.createElement('div');d.textContent=s;return d.innerHTML}

function renderSetup(){
  const open=!state.setupComplete||!state.tasks.length;
  $('#setupScreen').classList.toggle('hidden',!open);
  $('#setupList').innerHTML=state.tasks.length?state.tasks.map(t=>`<div class="setup-item"><span>${escapeHtml(t.text)}</span><button data-setup-delete="${t.id}" aria-label="Remove ${escapeHtml(t.text)}">×</button></div>`).join(''):'<p class="empty-list">NO MISSIONS LOADED YET</p>';
  $('#startArcade').disabled=!state.tasks.length;
  $('#setupScreen small').textContent=state.tasks.length?`${state.tasks.length} mission${state.tasks.length>1?'s':''} ready — the machine is unlocked`:'Add a mission to unlock the machine';
}
function render(){
  if(!active()&&pending().length&&state.setupComplete){pickRandom();return}
  const task=active();
  $('#activeTask').textContent=task?.text||'Add a mission to play';
  $('#missionNumber').textContent=String(Math.max(1,state.tasks.findIndex(t=>t.id===state.activeId)+1)).padStart(2,'0');
  $('#completeTask').disabled=!task||!state.setupComplete;
  $('#progressFill').style.width=task?'12%':'0%';$('#progressText').textContent=task?'0%':'—';
  $('#winCount').textContent=String(state.prizeCoins).padStart(3,'0');$('#totalWins').textContent=state.wins;$('#coinBalance').textContent=state.prizeCoins;
  const lvl=Math.floor(state.wins/5)+1,xp=state.wins%5;$('#level').textContent=lvl;$('#levelXp').textContent=`${xp} / 5`;$('#levelFill').style.width=`${xp/5*100}%`;
  $('#streakCount').textContent=state.streak;$('#soundToggle').innerHTML=`<span>${state.sound?'♫':'♩'}</span> ${state.sound?'MUSIC ON':'MUSIC OFF'}`;
  $('#taskBadge').textContent=pending().length;$('#dropCoin').disabled=state.coins<1||!state.setupComplete;
  $('#machineHint').textContent=state.coins?`${state.coins} coin${state.coins>1?'s':''} ready — drop one!`:'Complete your mission to earn a coin';
  $('#clawBadge').textContent=state.clawPlays;$('#clawPlayCount').textContent=String(state.clawPlays).padStart(3,'0');$('#playClaw').disabled=clawSessionActive||state.clawPlays<1||!state.setupComplete;$('#clawHint').textContent=clawSessionActive?'Use the arrow keys — bring the egg to the chute!':state.clawPlays?`${state.clawPlays} claw play${state.clawPlays>1?'s':''} ready — catch an egg!`:'Complete a mission to earn a claw play';
  $('#taskList').innerHTML=state.tasks.length?state.tasks.map(t=>`<div class="task-item ${t.done?'done':''} ${t.id===state.activeId?'active':''}"><div><p>${escapeHtml(t.text)}</p><small>${t.done?'COMPLETE':t.id===state.activeId?'ACTIVE MISSION':'WAITING'}</small></div><button data-delete="${t.id}" aria-label="Delete ${escapeHtml(t.text)}">×</button></div>`).join(''):'<p>No missions yet. Add one above!</p>';
  renderStore();
  renderSetup();
}
function renderStore(){
  const owned=hats.filter(h=>state.hatCollection[h.id]);
  $('#storeCoins').textContent=state.prizeCoins;$('#uniqueHats').textContent=owned.length;$('#totalHats').textContent=hats.length;$('#collectionFill').style.width=`${owned.length/hats.length*100}%`;
  $('#buyPack').disabled=state.prizeCoins<PACK_PRICE;const needed=PACK_PRICE-state.prizeCoins;$('#packHint').textContent=needed>0?`You need ${needed} more coin${needed===1?'':'s'}.`:'Pack ready — good luck!';
  $('#hatCollection').innerHTML=hats.map(h=>{const count=state.hatCollection[h.id]||0;return `<article class="hat-card rarity-${h.rarity} ${count?'':'locked'}"><span class="hat-icon">${count?h.icon:'❔'}</span><h4>${count?escapeHtml(h.name):'???'}</h4><span class="hat-rarity ${h.rarity}">${h.rarity.toUpperCase()}</span>${count>1?`<b class="hat-count">×${count}</b>`:''}</article>`}).join('');
}
function openStore(open=true){$('#hatStore').classList.toggle('open',open);$('#storeBackdrop').classList.toggle('open',open);$('#hatStore').setAttribute('aria-hidden',!open);if(open)renderStore()}
function pullHat(){
  const roll=Math.random(),rarity=roll<.60?'common':roll<.85?'rare':roll<.97?'epic':'legendary',pool=hats.filter(h=>h.rarity===rarity),hat=pool[Math.floor(Math.random()*pool.length)],isNew=!state.hatCollection[hat.id];
  state.prizeCoins-=PACK_PRICE;state.hatCollection[hat.id]=(state.hatCollection[hat.id]||0)+1;save();render();
  const reveal=$('#hatReveal');reveal.style.setProperty('--hat-color',rarityColors[rarity]);$('#hatRevealRarity').textContent=`${rarity.toUpperCase()} HAT!`;$('#hatRevealIcon').textContent=hat.icon;$('#hatRevealName').textContent=hat.name.toUpperCase();$('#hatRevealStatus').textContent=isNew?'NEW DISCOVERY!':`DUPLICATE ×${state.hatCollection[hat.id]}`;reveal.classList.add('show');
  tone(rarity==='legendary'?1047:784,.2,.05);if(rarity==='epic'||rarity==='legendary')setTimeout(()=>tone(1319,.25,.05),130);if(rarity!=='common')hatConfetti(rarity);
}
function hatConfetti(rarity){
  const palettes={rare:['#4fa8ff','#8dd8ff','#d9f3ff'],epic:['#a33ee8','#d868ff','#ff91e9'],legendary:['#ff9f24','#ffd44f','#fff0a3']},colors=palettes[rarity],layer=$('#confettiLayer');layer.innerHTML='';
  const count=rarity==='legendary'?110:rarity==='epic'?80:55;
  for(let i=0;i<count;i++){const bit=document.createElement('i');bit.className='confetti';bit.style.left=`${Math.random()*100}%`;bit.style.setProperty('--color',colors[i%colors.length]);bit.style.setProperty('--duration',`${2+Math.random()*1.8}s`);bit.style.setProperty('--delay',`${Math.random()*.7}s`);bit.style.setProperty('--rotation',`${Math.random()*360}deg`);if(i%3===0)bit.style.borderRadius='50%';layer.appendChild(bit)}
  setTimeout(()=>layer.innerHTML='',4700);
}
function addTask(text){state.tasks.push({id:Date.now()+Math.random(),text,done:false});save();render()}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove('show'),2200)}

function tone(freq,duration=.08,volume=.035,type='square',when=0){if(!state.sound)return;try{audioCtx=audioCtx||new AudioContext();const o=audioCtx.createOscillator(),g=audioCtx.createGain(),start=audioCtx.currentTime+when;o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(volume,start);g.gain.exponentialRampToValueAtTime(.001,start+duration);o.connect(g).connect(audioCtx.destination);o.start(start);o.stop(start+duration)}catch{}}
function startMusic(){
  if(!state.sound||musicTimer)return;
  audioCtx=audioCtx||new AudioContext();audioCtx.resume();
  const bass=[110,110,146.8,110,164.8,146.8,98,123.5],lead=[440,523.3,659.3,523.3,392,440,329.6,392];
  const tick=()=>{if(!state.sound){stopMusic();return}const i=musicStep++%8;tone(bass[i],.18,.018,'square');if(i%2===0)tone(lead[i],.11,.012,'square',.04)};
  tick();musicTimer=setInterval(tick,240);
}
function stopMusic(){clearInterval(musicTimer);musicTimer=null}

function completeMission(){const t=active();if(!t)return;t.done=true;state.wins++;state.coins++;state.clawPlays++;const today=new Date().toDateString(),yesterday=new Date(Date.now()-864e5).toDateString();if(state.lastWin!==today)state.streak=state.lastWin===yesterday?state.streak+1:1;state.lastWin=today;state.activeId=null;save();$('#progressFill').style.width='100%';$('#progressText').textContent='100%';tone(523,.1,.04);tone(784,.16,.04,'square',.11);toast('MISSION CLEAR! +1 PUSHER COIN · +1 CLAW PLAY');burst();setTimeout(render,850)}

function seedCoins(){const field=$('#coinField');field.innerHTML='';coinEls=[];const rows=[{y:25,n:7},{y:55,n:8},{y:84,n:8},{y:112,n:9}];rows.forEach((row,r)=>{for(let i=0;i<row.n;i++){const c=document.createElement('i');c.className='coin';c.dataset.row=r;c.style.left=`${i*(82/(row.n-1))+Math.random()*3}%`;c.style.top=`${row.y+Math.random()*7}px`;c.style.setProperty('--tilt',`${Math.random()*16-8}deg`);field.appendChild(c);coinEls.push(c)}})}
function prizePayout(){const roll=Math.random();return roll<.55?1:roll<.80?2:roll<.92?3:roll<.98?4:5}
function showReward(payout,machineSelector='#coinMachine .machine'){
  const popup=$('#rewardPopup'),labels=['','NICE PUSH!','DOUBLE DROP!','TRIPLE SCORE!','BIG WIN!','MEGA JACKPOT!'];
  $('#rewardLabel').textContent=labels[payout];$('#rewardAmount').textContent=payout;popup.classList.toggle('mega',payout===5);popup.classList.remove('show');void popup.offsetWidth;popup.classList.add('show');
  const flash=$('#celebrationFlash'),machine=$(machineSelector);flash.classList.remove('fire');machine.classList.remove('impact');void flash.offsetWidth;flash.classList.add('fire');machine.classList.add('impact');
  document.querySelector('.counter').classList.add('pulse');document.querySelector('.stats-grid>div:last-child').classList.add('pulse');setTimeout(()=>document.querySelectorAll('.pulse').forEach(x=>x.classList.remove('pulse')),800);
  const notes=payout===5?[523,659,784,1047,1319]:[523,659,784].slice(0,Math.min(3,payout+1));notes.forEach((n,i)=>tone(n,.18,.045,'square',i*.1));
  if(payout===5)megaConfetti();
}
function megaConfetti(){
  const layer=$('#confettiLayer'),colors=['#ff3ea5','#ffd74b','#44e7ed','#9c45ff','#ffffff'];layer.innerHTML='';
  for(let i=0;i<110;i++){const bit=document.createElement('i');bit.className='confetti';bit.style.left=`${Math.random()*100}%`;bit.style.setProperty('--color',colors[i%colors.length]);bit.style.setProperty('--duration',`${2.2+Math.random()*2}s`);bit.style.setProperty('--delay',`${Math.random()*.9}s`);bit.style.setProperty('--rotation',`${Math.random()*360}deg`);if(i%3===0)bit.style.borderRadius='50%';layer.appendChild(bit)}
  setTimeout(()=>layer.innerHTML='',5200);
}
function dropCoin(){if(state.coins<1)return;state.coins--;save();render();tone(680,.08,.04);const c=document.createElement('i');c.className='coin fall';c.dataset.row='0';c.style.left=`${36+Math.random()*25}%`;c.style.top='20px';c.style.setProperty('--tilt',`${Math.random()*12-6}deg`);$('#coinField').appendChild(c);coinEls.push(c);setTimeout(()=>{coinEls.forEach(el=>{el.style.top=`${parseFloat(el.style.top||0)+18+Math.random()*7}px`;el.style.left=`${Math.max(0,Math.min(88,parseFloat(el.style.left)+Math.random()*6-3))}%`});tone(330,.12,.04)},850);setTimeout(()=>{const payout=prizePayout();const edge=coinEls.filter(el=>parseFloat(el.style.top)>110).slice(0,payout);edge.forEach(el=>{el.classList.add('push-off');coinEls.splice(coinEls.indexOf(el),1)});state.prizeCoins+=payout;save();render();$('#jackpot').textContent=Number($('#jackpot').textContent)+payout*10;showReward(payout);setTimeout(()=>edge.forEach(el=>el.remove()),800)},1550)}
function seedEggs(){const bin=$('#eggBin'),colors=[['#ef4b3d','#8e201d'],['#3da7d8','#185276'],['#efb52f','#986312'],['#a65bd3','#572575'],['#4ebc78','#237044']];bin.innerHTML='';for(let i=0;i<10;i++){const egg=document.createElement('i'),c=colors[i%colors.length];egg.className=`egg ${i===5?'target':''}`;egg.style.left=`${4+(i%5)*19}%`;egg.style.bottom=`${Math.floor(i/5)*42}px`;egg.style.setProperty('--egg-color',c[0]);egg.style.setProperty('--egg-dark',c[1]);egg.style.setProperty('--egg-tilt',`${(i%5-2)*5}deg`);bin.appendChild(egg)}}
function playClaw(){if(state.clawPlays<1||clawSessionActive)return;state.clawPlays--;clawSessionActive=true;clawX=50;heldEgg=null;const claw=$('#clawAssembly');claw.style.left='50%';claw.classList.add('session');$('#clawStatus').textContent='ALIGN OVER AN EGG';save();render();tone(440,.1,.03);setTimeout(()=>tone(660,.1,.03),100)}
function moveClaw(direction){if(!clawSessionActive||clawBusy)return;clawX=Math.max(14,Math.min(68,clawX+direction*7));$('#clawAssembly').style.left=`${clawX}%`;$('#clawStatus').textContent=heldEgg?(clawX<=30?'OVER CHUTE — PRESS ↓':'MOVE EGG TO LEFT CHUTE'):'ALIGN OVER AN EGG';tone(170+clawX,.035,.012,'square')}
function dropClaw(){
  if(!clawSessionActive||clawBusy)return;
  if(heldEgg){releaseEgg();return}
  clawBusy=true;const claw=$('#clawAssembly'),eggs=[...document.querySelectorAll('#eggBin .egg')],egg=eggs.reduce((best,e)=>Math.abs(parseFloat(e.style.left)+7-clawX)<Math.abs(parseFloat(best.style.left)+7-clawX)?e:best,eggs[0]),hit=Math.abs(parseFloat(egg.style.left)+7-clawX)<=11;
  $('#clawStatus').textContent=hit?'GRABBING...':'CLAW DROPPING...';claw.classList.add('playing');tone(210,.18,.025,'sawtooth');
  if(hit)setTimeout(()=>{egg.style.opacity='0';tone(360,.12,.03)},1000);
  setTimeout(()=>{claw.classList.remove('playing');clawBusy=false;if(hit){egg.remove();egg.style.opacity='1';egg.className='egg held-egg';claw.appendChild(egg);heldEgg=egg;$('#clawStatus').textContent='MOVE EGG TO LEFT CHUTE'}else{endClaw('MISSED! NO PRIZE');tone(120,.25,.03,'sawtooth')}},2250);
}
function releaseEgg(){
  clawBusy=true;const won=clawX<=30,egg=heldEgg;egg.classList.add(won?'releasing':'missed-drop');$('#clawStatus').textContent=won?'EGG IN THE CHUTE!':'MISSED THE CHUTE!';tone(won?720:130,.2,.035);
  setTimeout(()=>{egg.remove();heldEgg=null;if(won){const payout=prizePayout();state.prizeCoins+=payout;save();render();showReward(payout,'#clawMachine .machine');$('#rewardLabel').textContent=payout===5?'GOLDEN EGG JACKPOT!':'EGG PRIZE!'}endClaw(won?'PRIZE CLAIMED!':'NO PRIZE — TRY AGAIN');seedEggs()},700);
}
function endClaw(message){clawSessionActive=false;clawBusy=false;$('#clawAssembly').classList.remove('session','playing');$('#clawStatus').textContent=message;render();setTimeout(()=>{if(!clawSessionActive)$('#clawStatus').textContent=state.clawPlays?'PRESS START':'EARN A PLAY'},1800)}
function switchGame(game){const claw=game==='claw';$('#coinMachine').classList.toggle('active',!claw);$('#coinMachine').hidden=claw;$('#clawMachine').classList.toggle('active',claw);$('#clawMachine').hidden=!claw;$('#coinGameTab').classList.toggle('active',!claw);$('#clawGameTab').classList.toggle('active',claw);$('#coinGameTab').setAttribute('aria-selected',!claw);$('#clawGameTab').setAttribute('aria-selected',claw)}
function burst(){for(let i=0;i<20;i++){const s=document.createElement('span');s.textContent=i%2?'★':'◆';Object.assign(s.style,{position:'fixed',zIndex:120,left:'50%',top:'45%',color:i%3?'#ffd74b':'#ff3ea5',pointerEvents:'none',transition:'1s',fontSize:'16px'});document.body.appendChild(s);requestAnimationFrame(()=>{s.style.transform=`translate(${Math.random()*500-250}px,${Math.random()*350-180}px) rotate(300deg)`;s.style.opacity='0'});setTimeout(()=>s.remove(),1100)}}
function openDrawer(open=true){$('#taskDrawer').classList.toggle('open',open);$('#drawerBackdrop').classList.toggle('open',open);$('#taskDrawer').setAttribute('aria-hidden',!open);if(open)setTimeout(()=>$('#taskInput').focus(),350)}

$('#setupForm').onsubmit=e=>{e.preventDefault();const i=$('#setupInput'),text=i.value.trim();if(!text)return;addTask(text);i.value='';tone(520,.07)};
$('#setupList').onclick=e=>{const id=Number(e.target.dataset.setupDelete);if(!id)return;state.tasks=state.tasks.filter(t=>t.id!==id);save();render()};
$('#startArcade').onclick=()=>{if(!state.tasks.length)return;state.setupComplete=true;pickRandom();startMusic();toast('ARCADE UNLOCKED — LET\'S PUSH!')};
$('#completeTask').onclick=completeMission;$('#dropCoin').onclick=dropCoin;$('#shuffleTask').onclick=()=>{if(pending().length>1){pickRandom(state.activeId);tone(420);toast('NEW MISSION SELECTED')}else toast('ADD MORE MISSIONS TO RANDOMIZE')};
$('#playClaw').onclick=playClaw;$('#coinGameTab').onclick=()=>switchGame('coin');$('#clawGameTab').onclick=()=>switchGame('claw');
$('#taskToggle').onclick=()=>openDrawer();$('#closeDrawer').onclick=()=>openDrawer(false);$('#drawerBackdrop').onclick=()=>openDrawer(false);
$('#storeToggle').onclick=()=>openStore();$('#closeStore').onclick=()=>openStore(false);$('#storeBackdrop').onclick=()=>openStore(false);$('#buyPack').onclick=pullHat;
$('#hatReveal').onclick=()=>$('#hatReveal').classList.remove('show');
$('#soundToggle').onclick=()=>{state.sound=!state.sound;save();state.sound?startMusic():stopMusic();render()};
$('#taskForm').onsubmit=e=>{e.preventDefault();const i=$('#taskInput'),text=i.value.trim();if(!text)return;addTask(text);i.value='';toast('MISSION ADDED')};
$('#taskList').onclick=e=>{const id=Number(e.target.dataset.delete);if(!id)return;state.tasks=state.tasks.filter(t=>t.id!==id);if(state.activeId===id)state.activeId=null;if(!state.tasks.length){state.setupComplete=false;stopMusic()}save();render()};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){openDrawer(false);openStore(false);$('#hatReveal').classList.remove('show')}
  if(!$('#clawMachine').hidden&&clawSessionActive&&['ArrowLeft','ArrowRight','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft')moveClaw(-1);if(e.key==='ArrowRight')moveClaw(1);if(e.key==='ArrowDown')dropClaw()}
});
document.addEventListener('pointerdown',()=>{const popup=$('#rewardPopup');if(popup.classList.contains('show'))popup.classList.remove('show')});
seedCoins();seedEggs();render();
