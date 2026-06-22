const panels=[...document.querySelectorAll('.panel')];
const navs=[...document.querySelectorAll('.nav')];
let current=0;
const progress=document.getElementById('progress');
const counterState=new WeakSet();
const motionTargets='.hero-step,.eyebrow,h1,h2,.section-lede,.lede,.metric-card,.india-card,.opening-infographic,.responsible-card,.ri-connector,.sdg-strip,.mini-card,.value-shift,.evidence-card,.flow-node,.channel-ribbon div,.diffusion-journey,.rogers-stage,.stat-strip div,.transition-risk-hero,.bottleneck-strip,.diagnosis-card,.callout,.pillar-card,.phase4-roadmap div,.final-recommendation,.reference-card,.phase5-bottom-note,.ai-disclosure-card,.human-responsibility-panel';

function formatCounter(value, suffix){
  if(suffix && suffix.includes('M ha')) return value.toFixed(value < 1 ? 1 : 0);
  if(value % 1 !== 0) return value.toFixed(1);
  return Math.round(value).toString();
}

function animateCounters(panel){
  panel.querySelectorAll('.counter').forEach(el=>{
    if(counterState.has(el)) return;
    counterState.add(el);
    const target=parseFloat(el.dataset.target||'0');
    const prefix=el.dataset.prefix||'';
    const suffix=el.dataset.suffix||'';
    const start=performance.now();
    const duration=1100;
    function tick(now){
      const t=Math.min(1,(now-start)/duration);
      const eased=1-Math.pow(1-t,4);
      const val=target*eased;
      el.textContent=`${prefix}${formatCounter(val,suffix)}${suffix}`;
      if(t<1) requestAnimationFrame(tick);
      else el.textContent=`${prefix}${formatCounter(target,suffix)}${suffix}`;
    }
    requestAnimationFrame(tick);
  });
}

function prepareMotion(panel){
  let index=0;
  panel.querySelectorAll(motionTargets).forEach(el=>{
    el.style.setProperty('--reveal-index', index++);
  });
}

function show(id){
  const next=document.getElementById(id);
  if(!next) return;
  const nextIndex=panels.findIndex(p=>p.id===id);
  document.body.classList.toggle('nav-forward', nextIndex>=current);
  document.body.classList.toggle('nav-back', nextIndex<current);
  panels.forEach(p=>p.classList.remove('active'));
  navs.forEach(n=>n.classList.remove('active'));
  prepareMotion(next);
  next.classList.add('active');
  document.body.dataset.current=id;
  document.querySelectorAll(`[data-panel="${id}"]`).forEach(n=>n.classList.add('active'));
  current=nextIndex;
  if(progress){
    progress.innerHTML=panels.map((_,i)=>`<span class="dot ${i===current?'active':''}"></span>`).join('');
    progress.setAttribute('aria-label',`${current+1} of ${panels.length}`);
    progress.setAttribute('title',`${current+1} / ${panels.length}`);
  }
  animateCounters(next);
  handlePanelAudio(id);
}

document.querySelectorAll('[data-panel]').forEach(el=>el.addEventListener('click',()=>show(el.dataset.panel)));
document.addEventListener('keydown',e=>{
  if(['ArrowRight','PageDown'].includes(e.key))show(panels[Math.min(current+1,panels.length-1)].id);
  if(['ArrowLeft','PageUp'].includes(e.key))show(panels[Math.max(current-1,0)].id);
  if(e.key==='Home')show(panels[0].id);
  if(e.key==='End')show(panels[panels.length-1].id);
});

const speakerBtn=document.getElementById('speakerBtn');
if(speakerBtn){speakerBtn.addEventListener('click',()=>document.body.classList.toggle('show-notes'));}

const crops={rice:['Rice: high-impact comparison crop','Useful for demonstrating input-cost reduction, water use reduction, and transition economics because rice is familiar, visible, and policy-relevant.'],millet:['Millets: strong fit','Drought-tolerant, traditional, and resilient crops pair well with low-input natural farming narratives.'],vegetables:['Vegetables: strong market story','Shorter cycles allow faster feedback and visible results; potential for local market premiums if certification and trust are built.'],orchards:['Orchards: mixed fit','Useful where mature tree crops benefit from soil health and mulch, but dense canopy may limit intercropping options.'],monsoon:['Monsoon constraints','Continuous rain and region-specific conditions may limit some SPK practices, especially intercropping and input preparation.']};
document.querySelectorAll('.crop').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.crop').forEach(x=>x.classList.remove('active'));b.classList.add('active');const [h,p]=crops[b.dataset.crop];document.getElementById('cropDisplay').innerHTML=`<h3>${h}</h3><p>${p}</p>`;}));
document.querySelectorAll('.strategy-wheel button').forEach(b=>b.addEventListener('click',()=>{document.getElementById('tipBox').textContent=b.dataset.tip;}));

// v5.0 Presentation engine
// Robust, persistent audio state machine for guided narration.
// Background music is global and loops continuously; narration is page-specific and never owns the soundtrack.
const backgroundMusic=document.getElementById('backgroundMusic');
const musicToggle=document.getElementById('musicToggle');
const narrationToggle=document.getElementById('narrationToggle');
const autoModeToggle=document.getElementById('autoModeToggle');
const presentationIntro=document.getElementById('presentationIntro');
const beginPresentation=document.getElementById('beginPresentation');

const MUSIC_FULL_VOLUME=0.22;
const MUSIC_DUCKED_VOLUME=0.075;
const MUSIC_END_VOLUME=0.12;
const NARRATION_VOLUME=0.56;
const OPENING_NARRATION_DELAY=4200;
const PAGE_NARRATION_DELAY=900;
const NEXT_PAGE_DELAY=1150;

const narrationTracks={
  'hero':'assets/audio/narration/hero.mp3',
  'responsible':'assets/audio/narration/responsible.mp3',
  'benefits':'assets/audio/narration/benefits.mp3',
  'diffusion':'assets/audio/narration/diffusion.mp3',
  'resistance':'assets/audio/narration/resistance.mp3',
  'proposal':'assets/audio/narration/proposal.mp3',
  'references':'assets/audio/narration/references.mp3',
  'ai-appendix':'assets/audio/narration/ai-appendix.mp3'
};
const closingNarrationSrc='assets/audio/narration/closing.mp3';

let musicFadeFrame=null;
let audioUnlocked=false;
let narrationEnabled=true;
let guidedMode=true;
let presentationStarted=false;
let activeNarrationKind='page';
let narrationTimer=null;
let nextPanelTimer=null;
let engineToken=0;

const narrationAudio=new Audio();
narrationAudio.preload='auto';
narrationAudio.playsInline=true;
narrationAudio.volume=NARRATION_VOLUME;

function currentPanelId(){
  return panels[current]?.id || 'hero';
}

function clearPresentationTimers(){
  if(narrationTimer){
    clearTimeout(narrationTimer);
    narrationTimer=null;
  }
  if(nextPanelTimer){
    clearTimeout(nextPanelTimer);
    nextPanelTimer=null;
  }
}

function invalidatePresentationWork(){
  engineToken+=1;
  clearPresentationTimers();
}

function fadeMusicTo(target,duration=650){
  if(!backgroundMusic) return;
  if(musicFadeFrame) cancelAnimationFrame(musicFadeFrame);
  const startVolume=backgroundMusic.volume;
  const start=performance.now();
  function tick(now){
    const t=Math.min(1,(now-start)/duration);
    const eased=1-Math.pow(1-t,3);
    backgroundMusic.volume=startVolume+(target-startVolume)*eased;
    if(t<1) musicFadeFrame=requestAnimationFrame(tick);
    else musicFadeFrame=null;
  }
  musicFadeFrame=requestAnimationFrame(tick);
}

function updateAudioUI(){
  const musicBlocked=!backgroundMusic || backgroundMusic.paused;
  const narrationPlaying=!narrationAudio.paused && narrationEnabled;
  document.body.classList.toggle('music-paused',musicBlocked);
  document.body.classList.toggle('narration-off',!narrationEnabled);
  document.body.classList.toggle('narration-playing',narrationPlaying);
  document.body.classList.toggle('guided-mode',guidedMode);
  document.body.classList.toggle('presentation-started',presentationStarted);

  if(musicToggle){
    musicToggle.setAttribute('aria-label',musicBlocked?'Play background music':'Pause background music');
    musicToggle.setAttribute('title',musicBlocked?'Play background music':'Pause background music');
    const label=musicToggle.querySelector('.music-state');
    if(label) label.textContent=musicBlocked?'Start music':'Music';
  }
  if(narrationToggle){
    narrationToggle.setAttribute('aria-label',narrationEnabled?'Pause narration':'Play narration');
    narrationToggle.setAttribute('title',narrationEnabled?'Pause narration':'Play narration');
    const label=narrationToggle.querySelector('.narration-state');
    if(label) label.textContent=narrationEnabled?'Narration':'Voice off';
  }
  if(autoModeToggle){
    autoModeToggle.setAttribute('aria-pressed',guidedMode?'true':'false');
    autoModeToggle.setAttribute('aria-label',guidedMode?'Turn guided presentation off':'Turn guided presentation on');
    autoModeToggle.setAttribute('title',guidedMode?'Turn guided presentation off':'Turn guided presentation on');
    const label=autoModeToggle.querySelector('.auto-state');
    if(label) label.textContent=guidedMode?'Guided on':'Guided off';
  }
}

function startMusic(){
  if(!backgroundMusic) return Promise.resolve(false);
  backgroundMusic.loop=true;
  backgroundMusic.volume=MUSIC_FULL_VOLUME;
  return backgroundMusic.play()
    .then(()=>{audioUnlocked=true;updateAudioUI();return true;})
    .catch(()=>{updateAudioUI();return false;});
}

function stopNarration({restoreMusic=true}={}){
  narrationAudio.pause();
  try{narrationAudio.currentTime=0;}catch(e){}
  activeNarrationKind='page';
  if(restoreMusic) fadeMusicTo(MUSIC_FULL_VOLUME,900);
  updateAudioUI();
}

function setNarrationSource(src){
  const absolute=new URL(src,window.location.href).href;
  if(narrationAudio.src!==absolute){
    narrationAudio.src=src;
    narrationAudio.load();
  }
}

function playNarration(src,token,kind='page'){
  if(token!==engineToken || !audioUnlocked || !narrationEnabled || !src) return;
  activeNarrationKind=kind;
  setNarrationSource(src);
  try{narrationAudio.currentTime=0;}catch(e){}
  narrationAudio.volume=NARRATION_VOLUME;
  fadeMusicTo(MUSIC_DUCKED_VOLUME,700);
  narrationAudio.play()
    .then(()=>{audioUnlocked=true;updateAudioUI();})
    .catch(()=>{
      // Do not retry in a loop. Restore the music and wait for the user's next explicit control action.
      if(token===engineToken){
        fadeMusicTo(MUSIC_FULL_VOLUME,700);
        updateAudioUI();
      }
    });
}

function schedulePanelNarration(id){
  if(!presentationStarted || !audioUnlocked || !narrationEnabled || !narrationTracks[id]) return;
  const token=engineToken;
  const delay=id==='hero' ? OPENING_NARRATION_DELAY : PAGE_NARRATION_DELAY;
  fadeMusicTo(MUSIC_FULL_VOLUME,500);
  narrationTimer=setTimeout(()=>{
    narrationTimer=null;
    if(token!==engineToken || currentPanelId()!==id) return;
    playNarration(narrationTracks[id],token,'page');
  },delay);
}

function handlePanelAudio(id){
  // Called by show(). It must fully cancel any pending narration or auto-advance before starting the new page.
  invalidatePresentationWork();
  stopNarration({restoreMusic:true});
  if(presentationStarted && narrationEnabled){
    schedulePanelNarration(id);
  }
}

function goToNextPanelFromNarration(token){
  if(token!==engineToken || !guidedMode || !presentationStarted) return;
  if(current < panels.length-1){
    fadeMusicTo(MUSIC_FULL_VOLUME,1000);
    nextPanelTimer=setTimeout(()=>{
      nextPanelTimer=null;
      if(token!==engineToken) return;
      show(panels[Math.min(current+1,panels.length-1)].id);
    },NEXT_PAGE_DELAY);
  }else{
    fadeMusicTo(MUSIC_FULL_VOLUME,900);
    nextPanelTimer=setTimeout(()=>{
      nextPanelTimer=null;
      if(token!==engineToken) return;
      activeNarrationKind='closing';
      playNarration(closingNarrationSrc,token,'closing');
    },900);
  }
}

function beginGuidedPresentation(){
  presentationStarted=true;
  guidedMode=true;
  narrationEnabled=true;
  if(presentationIntro) presentationIntro.classList.add('dismissed');
  invalidatePresentationWork();
  startMusic().finally(()=>{
    audioUnlocked=true;
    schedulePanelNarration(currentPanelId());
    updateAudioUI();
  });
}

if(backgroundMusic){
  backgroundMusic.volume=MUSIC_FULL_VOLUME;
  backgroundMusic.loop=true;
  backgroundMusic.addEventListener('play',updateAudioUI);
  backgroundMusic.addEventListener('pause',updateAudioUI);
}

if(beginPresentation){
  beginPresentation.addEventListener('click',event=>{
    event.stopPropagation();
    beginGuidedPresentation();
  });
}

if(musicToggle){
  musicToggle.addEventListener('click',event=>{
    event.stopPropagation();
    presentationStarted=true;
    if(presentationIntro) presentationIntro.classList.add('dismissed');
    if(!backgroundMusic) return;
    if(backgroundMusic.paused) startMusic();
    else {backgroundMusic.pause();updateAudioUI();}
  });
}

if(narrationToggle){
  narrationToggle.addEventListener('click',event=>{
    event.stopPropagation();
    presentationStarted=true;
    if(presentationIntro) presentationIntro.classList.add('dismissed');
    narrationEnabled=!narrationEnabled;
    invalidatePresentationWork();
    if(narrationEnabled){
      startMusic().finally(()=>{
        audioUnlocked=true;
        schedulePanelNarration(currentPanelId());
        updateAudioUI();
      });
    }else{
      stopNarration({restoreMusic:true});
      updateAudioUI();
    }
  });
}

if(autoModeToggle){
  autoModeToggle.addEventListener('click',event=>{
    event.stopPropagation();
    presentationStarted=true;
    if(presentationIntro) presentationIntro.classList.add('dismissed');
    guidedMode=!guidedMode;
    invalidatePresentationWork();
    if(guidedMode){
      narrationEnabled=true;
      startMusic().finally(()=>{
        audioUnlocked=true;
        schedulePanelNarration(currentPanelId());
        updateAudioUI();
      });
    }else{
      // Free navigation mode: stop queued auto-advance, but do not interrupt a currently playing narration.
      updateAudioUI();
    }
  });
}

narrationAudio.addEventListener('play',updateAudioUI);
narrationAudio.addEventListener('pause',updateAudioUI);
narrationAudio.addEventListener('ended',()=>{
  updateAudioUI();
  const token=engineToken;
  if(activeNarrationKind==='closing'){
    activeNarrationKind='page';
    fadeMusicTo(MUSIC_END_VOLUME,2200);
    return;
  }
  if(guidedMode && narrationEnabled){
    goToNextPanelFromNarration(token);
  }else{
    fadeMusicTo(MUSIC_FULL_VOLUME,1200);
  }
});

// Initialize the active panel after the presentation engine is available.
show(currentPanelId());
updateAudioUI();
