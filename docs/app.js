const $ = (id) => document.getElementById(id);
const pdfInput = $('pdfInput');
const pdfFrame = $('pdfFrame');
let pdfUrl = null;
let currentBar = 1;
let playing = false;
let timer = null;
let elapsedSeconds = 0;
let route = [];
let routeIndex = 0;

function makeRoute() {
  const start = Math.max(1, Number($('repeatStart').value) || 1);
  const end = Math.max(start + 1, Number($('repeatEnd').value) || start + 1);
  const mode = $('endingMode').value;
  if (mode === 'straight') {
    route = Array.from({ length: 24 }, (_, index) => index + 1);
  } else {
    const firstPass = Array.from({ length: end }, (_, index) => index + 1);
    const repeatPass = Array.from({ length: end - start + 1 }, (_, index) => start + index);
    const nextBar = mode === 'second' ? end + 2 : end + 1;
    const ending = mode === 'second' ? [end + 1] : [];
    const tail = Array.from({ length: Math.max(0, 24 - nextBar + 1) }, (_, index) => nextBar + index);
    route = [...firstPass, ...repeatPass, ...ending, ...tail];
  }
  const descriptions = {
    second: `Bars ${start}–${end} repeat once, then skip the 1st ending and continue at bar ${end + 1}.`,
    first: `Bars ${start}–${end} repeat once, then continue after the 1st ending.`,
    straight: 'Play straight through bars 1–24 without taking the repeat.'
  };
  $('routeNote').lastElementChild.textContent = descriptions[mode];
  routeIndex = Math.max(0, route.indexOf(currentBar));
  return route;
}

function setBar(bar) {
  currentBar = Math.min(24, Math.max(1, bar));
  $('barDisplay').innerHTML = `BAR <b>${currentBar}</b> <span>/ 24</span>`;
  $('playheadLabel').textContent = `BAR ${currentBar}`;
  const pct = ((currentBar - 1) / 23) * 100;
  $('timelineFill').style.width = `${pct}%`;
  $('timelineKnob').style.left = `${pct}%`;
  $('playhead').style.left = `calc(13% + ${pct * 0.74}%)`;
  $('playhead').style.opacity = pdfUrl ? '0' : '1';
}

function formatTime(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function stop() {
  playing = false;
  clearInterval(timer);
  $('playBtn').textContent = '▶';
  $('playBtn').setAttribute('aria-label', 'Start route preview');
}

function tick() {
  if (!route.length) makeRoute();
  if (routeIndex < route.length - 1) {
    routeIndex += 1;
    setBar(route[routeIndex]);
  } else {
    stop();
    return;
  }
  elapsedSeconds += 2;
  $('elapsed').textContent = formatTime(elapsedSeconds);
}

$('playBtn').addEventListener('click', () => {
  if (playing) return stop();
  if (currentBar >= 24) { currentBar = 1; elapsedSeconds = 0; $('elapsed').textContent = '00:00'; }
  makeRoute();
  playing = true;
  $('playBtn').textContent = 'Ⅱ';
  $('playBtn').setAttribute('aria-label', 'Pause route preview');
  const speed = Number($('speedSlider').value);
  timer = setInterval(tick, Math.max(350, 1800 * (100 / speed)));
});
$('backBtn').addEventListener('click', () => { stop(); routeIndex = 0; setBar(1); elapsedSeconds = 0; $('elapsed').textContent = '00:00'; });
$('nextBtn').addEventListener('click', () => {
  makeRoute();
  routeIndex = (routeIndex + 1) % route.length;
  setBar(route[routeIndex]);
});
$('speedSlider').addEventListener('input', (event) => {
  $('speedValue').textContent = `${event.target.value}%`;
  if (playing) { stop(); $('playBtn').click(); }
});
['repeatStart', 'repeatEnd', 'endingMode'].forEach((id) => $(id).addEventListener('input', () => { makeRoute(); }));
$('scoreStage').addEventListener('click', (event) => {
  if (event.target.closest('button') || event.target.closest('.pdf-frame-wrap')) return;
  const rect = event.currentTarget.getBoundingClientRect();
  setBar(1 + Math.round(((event.clientX - rect.left) / rect.width) * 23));
  makeRoute();
});
pdfInput.addEventListener('change', (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
  pdfUrl = URL.createObjectURL(file);
  pdfFrame.src = pdfUrl;
  $('pdfFrameWrap').classList.remove('hidden');
  $('scorePaper').classList.add('hidden');
  $('pageCounter').textContent = 'PDF VIEW';
  $('scoreName').textContent = file.name.replace(/\.pdf$/i, '');
  $('scoreMeta').textContent = 'PDF loaded · route preview only';
  $('uploadTitle').textContent = 'Replace score PDF';
  $('uploadHint').textContent = file.name;
  $('fileStatus').innerHTML = '<span class="file-bullet" style="background:#83a18a"></span><span>PDF ready in this session</span>';
  $('playhead').style.opacity = '0';
});
$('addRepeat').addEventListener('click', () => {
  $('routeNote').lastElementChild.textContent = 'This prototype supports one repeat section. Multiple sections are planned next.';
  $('repeatStart').focus();
});
$('readyBtn').addEventListener('click', () => {
  const dialog = $('helpDialog');
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else alert('This prototype previews repeat routes. Live microphone or MIDI score tracking is not connected yet.');
});
$('helpBtn').addEventListener('click', () => $('helpDialog').showModal());
$('closeHelp').addEventListener('click', () => $('helpDialog').close());
$('endingMode').addEventListener('change', makeRoute);
window.addEventListener('beforeunload', () => { stop(); if (pdfUrl) URL.revokeObjectURL(pdfUrl); });
makeRoute();
setBar(1);

