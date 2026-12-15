const $ = (id) => document.getElementById(id);
const pdfInput = $('pdfInput');
const pdfCanvas = $('pdfCanvas');
const pdfViewport = $('pdfViewport');
let pdfUrl = null;
let pdfDocument = null;
let pdfPageNumber = 1;
let pdfZoom = 1;
let pdfFitPage = true;
let pdfRenderTask = null;
let pdfRenderVersion = 0;
let resizeTimer = null;
let currentBar = 1;
let playing = false;
let timer = null;
let elapsedSeconds = 0;
let route = [];
let routeIndex = 0;

let pdfLibraryPromise = null;

function loadPdfLibrary() {
  if (!pdfLibraryPromise) {
    pdfLibraryPromise = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.mjs').then((library) => {
      library.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.mjs';
      return library;
    });
  }
  return pdfLibraryPromise;
}
function setPdfStatus(message) {
  $('pdfStatus').textContent = message;
  $('pdfStatus').classList.toggle('hidden', !message);
}

function makeRoute() {
  const startValue = $('repeatStart').value.trim();
  const endValue = $('repeatEnd').value.trim();
  const mode = $('endingMode').value;
  const noRepeat = !startValue && !endValue;
  const incompleteRepeat = Boolean(startValue) !== Boolean(endValue);

  if (noRepeat || incompleteRepeat || mode === 'straight') {
    route = Array.from({ length: 24 }, (_, index) => index + 1);
  } else {
    const start = Math.max(1, Number(startValue));
    const end = Math.max(start + 1, Number(endValue));
    const firstPass = Array.from({ length: end }, (_, index) => index + 1);
    const repeatPass = Array.from({ length: end - start + 1 }, (_, index) => start + index);
    const nextBar = mode === 'second' ? end + 2 : end + 1;
    const ending = mode === 'second' ? [end + 1] : [];
    const tail = Array.from({ length: Math.max(0, 24 - nextBar + 1) }, (_, index) => nextBar + index);
    route = [...firstPass, ...repeatPass, ...ending, ...tail];
  }

  if (noRepeat) {
    $('routeNote').lastElementChild.textContent = 'No repeat bars set; the route will play straight through.';
  } else if (incompleteRepeat) {
    $('routeNote').lastElementChild.textContent = 'Enter both repeat bars, or leave both blank for a song with no repeat.';
  } else if (mode === 'straight') {
    $('routeNote').lastElementChild.textContent = 'Play straight through bars 1–24 without taking the repeat.';
  } else {
    const start = Math.max(1, Number(startValue));
    const end = Math.max(start + 1, Number(endValue));
    const descriptions = {
      second: `Bars ${start}–${end} repeat once, then skip the 1st ending and continue at bar ${end + 1}.`,
      first: `Bars ${start}–${end} repeat once, then continue after the 1st ending.`
    };
    $('routeNote').lastElementChild.textContent = descriptions[mode];
  }

  const showRepeat = !noRepeat && !incompleteRepeat && mode !== 'straight';
  $('repeatMarker').classList.toggle('hidden', !showRepeat);
  $('endingRow').classList.toggle('hidden', !showRepeat);
  $('repeatMarkerLabel').textContent = showRepeat
    ? `repeat bars ${startValue}–${endValue}`
    : 'repeat bars';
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
  $('playhead').style.opacity = pdfDocument ? '0' : '1';
}

async function renderPdfPage() {
  if (!pdfDocument) return;
  const renderVersion = ++pdfRenderVersion;
  if (pdfRenderTask) {
    pdfRenderTask.cancel();
    pdfRenderTask = null;
  }
  const page = await pdfDocument.getPage(pdfPageNumber);
  if (renderVersion !== pdfRenderVersion) return;

  const baseViewport = page.getViewport({ scale: 1 });
  const availableWidth = Math.max(100, pdfViewport.clientWidth - 18);
  const availableHeight = Math.max(120, pdfViewport.clientHeight - 18);
  const fitScale = Math.min(availableWidth / baseViewport.width, availableHeight / baseViewport.height);
  const scale = fitScale * pdfZoom;
  const viewport = page.getViewport({ scale });
  const outputScale = Math.min(window.devicePixelRatio || 1, 2);
  const context = pdfCanvas.getContext('2d', { alpha: false });
  pdfCanvas.width = Math.floor(viewport.width * outputScale);
  pdfCanvas.height = Math.floor(viewport.height * outputScale);
  pdfCanvas.style.width = `${Math.floor(viewport.width)}px`;
  pdfCanvas.style.height = `${Math.floor(viewport.height)}px`;

  pdfRenderTask = page.render({
    canvas: pdfCanvas,
    canvasContext: context,
    viewport,
    transform: outputScale === 1 ? null : [outputScale, 0, 0, outputScale, 0, 0]
  });
  try {
    await pdfRenderTask.promise;
    if (renderVersion === pdfRenderVersion) {
      $('pdfPageInput').value = String(pdfPageNumber);
      $('pdfPageCount').textContent = String(pdfDocument.numPages);
      $('pdfPrev').disabled = pdfPageNumber <= 1;
      $('pdfNext').disabled = pdfPageNumber >= pdfDocument.numPages;
      pdfViewport.scrollTop = 0;
      pdfViewport.scrollLeft = 0;
      setPdfStatus('');
    }
  } catch (error) {
    if (error?.name !== 'RenderingCancelledException') setPdfStatus('This page could not be rendered. Try another PDF.');
  }
}

function updatePdfZoom(zoom) {
  pdfFitPage = false;
  pdfZoom = Math.min(4, Math.max(0.65, zoom));
  renderPdfPage();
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
pdfInput.addEventListener('change', async (event) => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  setPdfStatus('Loading score…');
  try {
    const pdfjsLib = await loadPdfLibrary();
    const data = await file.arrayBuffer();
    pdfDocument = await pdfjsLib.getDocument({ data }).promise;
    pdfPageNumber = 1;
    pdfZoom = 1;
    pdfFitPage = true;
    $('pdfFrameWrap').classList.remove('hidden');
    $('scorePaper').classList.add('hidden');
    $('pageCounter').textContent = `${pdfDocument.numPages} PAGE${pdfDocument.numPages === 1 ? '' : 'S'}`;
    $('scoreName').textContent = file.name.replace(/\.pdf$/i, '');
    $('scoreMeta').textContent = `${pdfDocument.numPages} page${pdfDocument.numPages === 1 ? '' : 's'} · fit page`;
    $('uploadTitle').textContent = 'Replace score PDF';
    $('uploadHint').textContent = file.name;
    $('fileStatus').innerHTML = '<span class="file-bullet" style="background:#83a18a"></span><span>PDF ready · stays on this device</span>';
    await renderPdfPage();
  } catch (error) {
    console.error('PDF loading failed:', error);
    setPdfStatus('The PDF viewer could not load. Check your connection, then try again.');
  }
});
$('pdfPrev').addEventListener('click', () => { if (pdfPageNumber > 1) { pdfPageNumber -= 1; renderPdfPage(); } });
$('pdfNext').addEventListener('click', () => { if (pdfDocument && pdfPageNumber < pdfDocument.numPages) { pdfPageNumber += 1; renderPdfPage(); } });
$('pdfPageInput').addEventListener('change', () => {
  if (!pdfDocument) return;
  pdfPageNumber = Math.min(pdfDocument.numPages, Math.max(1, Number($('pdfPageInput').value) || 1));
  renderPdfPage();
});
$('pdfZoomIn').addEventListener('click', () => updatePdfZoom(pdfZoom * 1.25));
$('pdfZoomOut').addEventListener('click', () => updatePdfZoom(pdfZoom / 1.25));
$('pdfFit').addEventListener('click', () => { pdfFitPage = true; pdfZoom = 1; renderPdfPage(); });
$('addRepeat').addEventListener('click', () => {
  $('routeNote').lastElementChild.textContent = 'Enter the start and end bars to add a repeat section.';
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
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (pdfDocument && pdfFitPage) renderPdfPage(); }, 120);
});
window.addEventListener('beforeunload', () => {
  stop();
  if (pdfRenderTask) pdfRenderTask.cancel();
  if (pdfUrl) URL.revokeObjectURL(pdfUrl);
});
makeRoute();
setBar(1);



