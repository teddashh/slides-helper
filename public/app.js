import {samplesFor,requestedLanguage,loadSample,createNarratedCopy} from './samples.js';
import {openBrand} from './brand.js';
import {brandTheme} from './core/brand.js';
import {openPhoto} from './photo.js';
import {setupEditions} from './editions.js';
import {setupPageHistory} from './page-history.js';
import {setupLiveVoice} from './live-voice.js';
import {openVoiceStudio} from './voice-studio.js';
import {setupQuickStart} from './quick-start.js';
import {chooseImportMode,regionEditor} from './regions.js';
import {canvasLayouts,compareCanvasLayouts,fillLayoutSelect,fixedLayout} from './editor-layouts.js';
import {updateSlideBody} from './core/design.js';
import {isFinalized, reviewDeck, reopenWorkflow, replaceWorkflowSlides, updateSpeaker} from './core/workflow.js';
import { createDeck, validateDeck, fromMarkdown } from './core/deck.js';
import { openBriefStore, checkpointDecks, recoverDecks, openDocumentStore, readDocument, writeDocument, readDeckRecords, saveDeckRecord, deleteDeckRecord } from './storage.js';
import { setupSlideExport } from './studio-tools.js';
import { setupRehearsal } from './rehearsal-ui.js';
import { setupWorkflow } from './workflow-ui.js';
import { setupIcons } from './icon-ui.js';
import { setupAISettings } from './ai-settings.js';
import { setupGeneration } from './generation.js';
import { strings } from './i18n.js';
import { renderSlide, drawTracks, safeTheme, themeName } from './render.js';

/** @typedef {{
 * 'connection': HTMLElement,
 * 'language': HTMLButtonElement,
 * 'main': HTMLElement,
 * 'library': HTMLElement,
 * 'new-deck': HTMLButtonElement,
 * 'import-deck': HTMLButtonElement,
 * 'markdown-open': HTMLButtonElement,
 * 'templates': HTMLElement,
 * 'refresh-server': HTMLButtonElement,
 * 'deck-list': HTMLElement,
 * 'editor': HTMLElement,
 * 'back': HTMLButtonElement,
 * 'deck-title': HTMLInputElement,
 * 'save-state': HTMLElement,
 * 'sync-deck': HTMLButtonElement,
 * 'export-json': HTMLButtonElement,
 * 'export-pptx': HTMLButtonElement,
 * 'present': HTMLButtonElement,
 * 'add-slide': HTMLButtonElement,
 * 'slide-list': HTMLElement,
 * 'move-up': HTMLButtonElement,
 * 'move-down': HTMLButtonElement,
 * 'duplicate-slide': HTMLButtonElement,
 * 'remove-slide': HTMLButtonElement,
 * 'slide-number': HTMLElement,
 * 'undo': HTMLButtonElement,
 * 'redo': HTMLButtonElement,
 * 'print': HTMLButtonElement,
 * 'preview': HTMLElement,
 * 'slide-title': HTMLInputElement,
 * 'slide-body': HTMLTextAreaElement,
 * 'slide-notes': HTMLTextAreaElement,
 * 'theme': HTMLSelectElement,
 * 'layout': HTMLSelectElement,
 * 'duration': HTMLInputElement,
 * 'voice': HTMLSelectElement,
 * 'speech-rate': HTMLInputElement,
 * 'read-notes': HTMLButtonElement,
 * 'stop-notes': HTMLButtonElement,
 * 'delete-deck': HTMLButtonElement,
 * 'toast': HTMLElement,
 * 'file-input': HTMLInputElement,
 * 'markdown-dialog': HTMLDialogElement,
 * 'markdown-text': HTMLTextAreaElement,
 * 'markdown-create': HTMLButtonElement,
 * 'confirm-dialog': HTMLDialogElement,
 * 'confirm-title': HTMLElement,
 * 'confirm-text': HTMLElement,
 * 'presenter': HTMLElement,
 * 'presenter-title': HTMLElement,
 * 'audience': HTMLButtonElement,
 * 'fullscreen': HTMLButtonElement,
 * 'exit-presenter': HTMLButtonElement,
 * 'live-slide': HTMLElement,
 * 'drawing': HTMLCanvasElement,
 * 'live-notes': HTMLElement,
 * 'elapsed': HTMLElement,
 * 'target': HTMLElement,
 * 'timer-pause': HTMLButtonElement,
 * 'timer-reset': HTMLButtonElement,
 * 'live-read': HTMLButtonElement,
 * 'live-pause': HTMLButtonElement,
 * 'live-stop': HTMLButtonElement,
 * 'note-size': HTMLInputElement,
 * 'next-title': HTMLElement,
 * 'previous': HTMLButtonElement,
 * 'live-counter': HTMLElement,
 * 'next': HTMLButtonElement,
 * 'draw-toggle': HTMLButtonElement,
 * 'pen-color': HTMLInputElement,
 * 'record-drawing': HTMLButtonElement,
 * 'replay-drawing': HTMLButtonElement,
 * 'clear-drawing': HTMLButtonElement,
 * 'print-deck': HTMLElement,
 * 'version-list': HTMLSelectElement,
 * 'save-version': HTMLButtonElement,
 * 'restore-version': HTMLButtonElement,
 * 'suggest-layout': HTMLButtonElement,
 * 'convert-slide': HTMLButtonElement,
 * 'server-versions': HTMLSelectElement,
 * 'load-versions': HTMLButtonElement,
 * 'restore-server-version': HTMLButtonElement,
 * }} Elements */
/** @template {string} K @param {K} id @returns {K extends keyof Elements ? Elements[K] : HTMLElement} */
const $ = id => /** @type {K extends keyof Elements ? Elements[K] : HTMLElement} */ (document.getElementById(id));
let quickStart;
const NAMESPACE = document.querySelector('meta[name="storage-namespace"]')?.getAttribute('content') || 'slides-helper';
const STORAGE = `${NAMESPACE}.library.v1`;
const HISTORY = `${NAMESPACE}.history.v1`;
const STATIC_MODE = document.querySelector('meta[name="slides-mode"]')?.getAttribute('content') === 'static';
let language = requestedLanguage() ?? readStorage(`${NAMESPACE}.language`, 'zh');
if (!strings[language]) language = 'zh';
const t = key => strings[language][key] || strings.en[key] || key;
let themes = [], examples = [], library = {}, histories = {};
let deck = null, selected = 0, presenting = false, serverAvailable = false, visualImport = false;
let preparing = false;
let pendingSlideBase = null;
let undoStack = [], redoStack = [], toastTimer = 0, autosaveTimer = 0, inputUndoTimer = 0;
let voiceList = [], readQueue = [], activeUtterance = null, speechGeneration = 0;
let elapsed = 0, timerStart = 0, timerPaused = false, timerInterval = 0;
let drawingEnabled = false, recording = false, recordingStart = 0, activeTrack = null, replayFrame = 0, broadcastFrame = 0;
let restoredRevision = 0;
let workflowUI, iconUI, slideExportUI, rehearsalUI, liveVoice;
let continueVoice=false;
/** @type {IDBDatabase | null} */
let documents = null;
let recoveryStore = null;
let writeQueue = Promise.resolve();
const pendingDecks = new Set();
let activeWrite = null;
let deckWrites = Promise.resolve();
function persistDeckEntry(id) {
  if (!documents) { $('save-state').textContent = t('storageBlocked'); return; }
  $('save-state').textContent = t('saving');
  library[id].writeId = crypto.randomUUID();
  pendingDecks.add(id);
  if (!activeWrite) deckWrites = drainDeckWrites();
}
async function drainDeckWrites() {
  try {
    while (pendingDecks.size) {
      const key = pendingDecks.values().next().value; pendingDecks.delete(key);
      if (!library[key]) continue;
      activeWrite = {id:key, token:library[key].writeId};
      const result = await saveDeckRecord(documents, clone(library[key]), t('conflictSuffix'));
      if (result.historySkipped) toast(language==='zh'?'簡報已儲存，裝置空間不足，未保留此頁改版紀錄。':'Deck saved. Insufficient storage for slide history.');
      if (result.conflict) {
        const latest = library[key] || result.entry;
        const newId = result.entry.deck.id;
        library[newId] = { ...latest, deck: { ...latest.deck, id: newId, revision: 0, title: result.entry.deck.title }, storageRevision: result.entry.storageRevision };
        if (result.previous) library[key] = result.previous; else delete library[key];
        pendingDecks.delete(key); pendingDecks.add(newId);
        if (deck?.id === key) { deck = clone(library[newId].deck); $('deck-title').value = deck.title; }
        toast(t('tabConflict')); renderLibrary();
      } else if (library[key]) {
        library[key].storageRevision = result.entry.storageRevision;
        quickStart?.saved(key);
        workflowUI?.saved(key);
      }
    }
    if (!pendingSlideBase) $('save-state').textContent = t('saved');
  } catch {
    $('save-state').textContent = t('saveError');
    toast(t('saveError'));
  } finally { activeWrite = null; }
}
function persistDocument(key, value) {
  if (!documents) { toast(t('storageBlocked')); return; }
  const payload = clone(value);
  writeQueue = writeQueue.then(() => writeDocument(documents, key, payload)).catch(() => toast(t('saveError')));
}
const sessionId = crypto.randomUUID();
const audienceId = new URLSearchParams(location.search).get('audience');
let channel = null;

function readStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch (error) { toast(error.name === 'QuotaExceededError' ? t('saveError') : t('storageBlocked')); return false; }
}
function toast(message) {
  clearTimeout(toastTimer); $('toast').textContent = message; $('toast').hidden = false;
  toastTimer = window.setTimeout(() => { $('toast').hidden = true; }, 6500);
}
function element(tag, text, className) {
  const el = document.createElement(tag); if (text != null) el.textContent = text; if (className) el.className = className; return el;
}
function currentTheme() {
  return brandTheme(themes.find(item => item.id === deck?.theme) || themes[0] || safeTheme(),deck?.brand);
}
function editBrand(index,after=()=>{}) {
  const source=currentDeck();
  if(!source||isFinalized(source))return;
  openBrand({deck:source,index,theme:currentTheme(),themes,language,download,save:brand=>{
    if(source!==deck||isFinalized(deck))return false;
    let next=validateDeck({...source,brand});
    if(next.workflow?.stage==='design')next=reviewDeck(next);
    remember();deck=next;saveLocal();renderEditor();after();return true;
  }});
}
function currentSlide() { return deck?.slides[selected]; }
/** @param {Event} event */
function inputValue(event) { const target = event.target; return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement ? target.value : ''; }
function clone(value) { return structuredClone(value); }
function stamp() { return new Date().toISOString(); }
function flushSlideEdit() {
  if (!pendingSlideBase) return true;
  const previous = pendingSlideBase; pendingSlideBase = null; clearTimeout(autosaveTimer); autosaveTimer = 0;
  try { const reconciled = replaceWorkflowSlides(previous, deck.slides); deck = { ...deck, slides: reconciled.slides, workflow: reconciled.workflow }; return true; }
  catch (error) { deck = previous; selected = Math.min(selected, deck.slides.length - 1); renderEditor(); toast(`${t('invalidChange')} ${error.message}`); return false; }
}
function currentDeck() { if (pendingSlideBase) saveLocal(); return deck; }
function saveLocal() {
  if (!deck || !flushSlideEdit()) return false;
  let candidate;
  try { candidate = validateDeck(deck); }
  catch (error) {
    const previous = library[deck.id]?.deck;
    if (previous) {
      deck = clone(previous); selected = Math.min(selected, deck.slides.length - 1);
      renderEditor(); if (presenting) renderLive();
    }
    $('save-state').textContent = t('invalidChange');
    toast(`${t('invalidChange')} ${error.message}`);
    return false;
  }
  library[deck.id] = { deck: candidate, modifiedAt: stamp(), dirty: true, storageRevision: library[deck.id]?.storageRevision || 0 };
  persistDeckEntry(deck.id);
  return true;
}
function scheduleSave() { $('save-state').textContent = t('saving'); clearTimeout(autosaveTimer); if (pendingSlideBase) autosaveTimer = window.setTimeout(() => saveLocal(), 250); else saveLocal(); }
function remember() {
  if (!deck) return;
  flushSlideEdit();
  undoStack.push(JSON.stringify(deck)); if (undoStack.length > 40) undoStack.shift(); redoStack = []; updateUndo();
}
function updateUndo() { $('undo').disabled = !undoStack.length; $('redo').disabled = !redoStack.length; }
function commitSlides(slides, next = selected, { full = false } = {}) {
  if (isFinalized(deck) || !flushSlideEdit()) return false;
  let candidate;
  try { candidate = replaceWorkflowSlides(deck, slides); }
  catch (error) { saveLocal(); toast(`${t('invalidChange')} ${error.message}`); renderEditor(); return false; }
  remember(); deck = candidate; selected = Math.min(next, deck.slides.length - 1); saveLocal();
  if (full) renderEditor(); else renderPreview(); return true;
}
function changeSlide(update, { full = false } = {}) {
  return commitSlides(deck.slides.map((slide, index) => index === selected ? { ...slide, ...update } : slide), selected, { full });
}
function undo(redo = false) {
  if (isFinalized(deck)) return;
  flushSlideEdit();
  const source = redo ? redoStack : undoStack, target = redo ? undoStack : redoStack;
  if (!source.length) return;
  target.push(JSON.stringify(deck));
  const restored = JSON.parse(source.pop());
  // Snapshots taken before a cross-tab conflict still refer to the original.
  // Undo changes the contents of the active copy, never its storage identity.
  if (restored.id !== deck.id) {
    restored.id = deck.id;
    restored.title = deck.title;
  }
  restored.revision = deck.revision;
  deck = restored;
  selected = Math.min(selected, deck.slides.length - 1);
  saveLocal(); renderEditor(); updateUndo();
}
function formatTime(seconds) { const s = Math.max(0, Math.floor(seconds)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }
function applyLanguage() {
  document.getElementById("editing-guide").setAttribute("href","https://github.com/teddashh/slides-helper/blob/main/docs/EDITING"+(language==="en"?".en":"")+".md");
  if(requestedLanguage()){
    const url=new URL(location.href);
    url.searchParams.set('lang',language);
    history.replaceState(null,'',url);
  }
  for(const link of document.querySelectorAll('a[href*="guide.html"]')){
    if(link instanceof HTMLAnchorElement)link.search=language==='en'?'?lang=en':'';
  }
  document.documentElement.lang = language === 'zh' ? 'zh-Hant' : 'en';
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.getAttribute('data-i18n')); });
  $('language').textContent = language === 'zh' ? 'English' : '繁體中文';
  $('connection').textContent = t(serverAvailable ? 'server' : 'local');
  $('deck-title').ariaLabel = language === 'zh' ? '簡報名稱' : 'Presentation title';
  renderTemplates(); renderLibrary(); populateThemes();
  if (deck) renderEditor();
  workflowUI?.render();
}
function renderTemplates() {
  $('templates').replaceChildren(...themes.map(candidate => {
    const theme = safeTheme(candidate), button = element('button', null, 'template');
    button.dataset.theme = theme.id;
    const preview = element('div', null, 'template-preview slide-frame');
    const sample = examples.find(item => item.theme === theme.id);
    const first = sample?.slides[0] || createDeck(themeName(theme, language), theme.id).slides[0];
    renderSlide(preview, first, theme, 0, sample?.slides.length || 1, sample?.title || first.title);
    const meta = element('div', null, 'template-meta');
    meta.append(element('strong', themeName(theme, language)), element('small', t('example') + ' ↗'));
    button.append(preview, meta); button.addEventListener('click', () => createFromTheme(theme.id)); return button;
  }));
}
function sortedDecks() { return Object.values(library).sort((a,b)=>(b.modifiedAt||'').localeCompare(a.modifiedAt||'')).map(entry=>entry.deck); }
function renderLibrary() {
  quickStart?.translate();
  let selection = 0;
  const entries = Object.values(library).sort((a, b) => (b.modifiedAt || '').localeCompare(a.modifiedAt || ''));
  if (!entries.length) { $('deck-list').replaceChildren(element('p', t('empty'), 'empty')); return; }
  $('deck-list').replaceChildren(...entries.map(entry => {
    const d = entry.deck, button = element('button', null, 'deck-card');
    const planning = d.workflow?.stage === 'outline';
    const count = planning ? d.workflow.outline.length : d.slides.length;
    const icon = element('span', String(count).padStart(2, '0'), 'deck-icon');
    const theme = safeTheme(themes.find(item => item.id === d.theme)); icon.style.backgroundColor = theme.background; icon.style.color = theme.foreground;
    const text = element('span', null, 'deck-text'); text.append(element('strong', d.title), element('small', `${t(planning ? 'outlineDraft' : isFinalized(d) ? 'approved' : 'draft')} · ${count} ${t('slideCount')} · ${new Date(entry.modifiedAt || Date.now()).toLocaleDateString(language === 'zh' ? 'zh-TW' : 'en-US')}`));
    button.append(icon, text);
    button.addEventListener('click', async () => {
      const request = ++selection;
      try {
        if (documents && !Object.hasOwn(histories, d.id)) {
          const list = await readDocument(documents, `history:${d.id}`);
          // A newer choice or a replaced library invalidates this selection.
          if (selection !== request || !button.isConnected || $('library').hidden || document.querySelector('dialog[open]')) return;
          histories[d.id] = list || [];
        }
        openDeck(d);
        if (planning) workflowUI.open();
      } catch (error) {
        if (selection === request && button.isConnected) toast(error.message);
      }
    });
    return button;
  }));
}
function populateThemes() {
  $('theme').replaceChildren(...themes.map(theme => { const option = element('option', themeName(theme, language)); option.value = theme.id; return option; }));
}
function createFromTheme(id) {
  const source = examples.find(example => example.theme === id);
  const candidate = source ? clone(source) : createDeck(t('newTitle'), id);
  candidate.id = crypto.randomUUID(); candidate.revision = 0; candidate.theme = id;
  candidate.slides.forEach(slide => { slide.id = crypto.randomUUID(); });
  openDeck(validateDeck(candidate)); saveLocal();
}
function openDeck(candidate) {
  if (deck) saveLocal(); $('author-notes').removeAttribute('open'); clearTimeout(inputUndoTimer); inputUndoTimer = 0;
  leavePreparation(); deck = validateDeck(clone(candidate)); selected = 0; undoStack = []; redoStack = [];
  $('library').hidden = true; $('editor').hidden = false; renderEditor(); window.scrollTo(0, 0);
}
function editPhoto(index,after=()=>{}) {
  const source=currentDeck();
  if(!source||isFinalized(source))return;
  openPhoto({slide:source.slides[index],theme:currentTheme(),index,total:source.slides.length,title:source.title,language,save:photo=>{
    if(source!==deck||isFinalized(deck))return false;
    const slides=deck.slides.map((item,i)=>i===index?{...item,photo}:item);
    if(!commitSlides(slides,index,{full:true}))return false;
    after();return true;
  }});
}
function renderPreview() {
  const slide = currentSlide(); if (!slide) return;
  renderSlide($('preview'), slide, currentTheme(), selected, deck.slides.length, deck.title);
  $('slide-number').textContent = `${t('slide')} ${String(selected + 1).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`;
  renderSlideList();
}
function renderSlideList() {
  $('slide-list').replaceChildren(...deck.slides.map((slide, index) => {
    const item = element('li'); const button = element('button', null, 'slide-select' + (index === selected ? ' active' : ''));
    button.setAttribute('aria-current', index === selected ? 'true' : 'false');
    button.append(element('span', String(index + 1).padStart(2, '0')), element('span', slide.title || t('newSlide')));
    button.addEventListener('click', () => { if (!saveLocal()) return; stopPlayback(); selected = index; renderEditor(); }); item.append(button); return item;
  }));
  $('move-up').disabled = selected === 0; $('move-down').disabled = selected === deck.slides.length - 1;
  $('remove-slide').disabled = deck.slides.length === 1;
}
function leavePreparation() {
  preparing = false;
  stopPlayback();
  rehearsalUI?.deactivate();
}
function stageUI() {
  const locked = isFinalized(deck);
  if (!locked && preparing) leavePreparation();
  const ready = locked && !preparing;
  $('voice-open').hidden = !locked;
  $('voice-open').textContent = language==='zh'?'我的聲音與畫記':'Voice & ink';
  $('editor').dataset.stage = preparing ? 'rehearsal' : ready ? 'ready' : 'design';
  $('stage-name').textContent = t(preparing ? 'rehearsal' : ready ? 'approved' : 'draft');
  $('deck-title').readOnly = locked;
  for (const id of ['preview-deck','review-deck','workflow-resume','ai-revise','add-slide','undo','redo','author-fields']) {
    if ($(id)) $(id).hidden = locked;
  }
  document.querySelectorAll('.inspector,.slide-actions').forEach(node => { if (node instanceof HTMLElement) node.hidden = locked; });
  for (const id of ['ready-caption','reopen-design','rehearse','present']) $(id).hidden = !ready;
  for (const id of ['end-rehearsal','practice','speaker-fields','rehearsal-settings']) $(id).hidden = !preparing;
  $('review-deck').textContent = t(deck.workflow?.stage === 'outline' ? 'reviewOutline' : 'reviewDeck');
  const notesHost = $(preparing ? 'speaker-script' : 'author-notes');
  if ($('notes-field').parentElement !== notesHost) notesHost.append($('notes-field'));
  if (preparing) {
    const seconds = deck.slides.reduce((sum,slide) => sum + (slide.sections?.length
      ? slide.sections.reduce((n,section) => n + section.duration, 0) : slide.duration), 0);
    $('talk-total').textContent = t('totalTime') + ' · ' + (seconds ? formatTime(seconds) : t('untimed'));
    populateVoices();
    rehearsalUI.render();
  }
}
function prepareTalk(active) {
  if (!isFinalized(deck) || presenting || !saveLocal()) return;
  leavePreparation();
  preparing = active;
  renderEditor();
  window.scrollTo(0, 0);
  $(active ? 'practice' : 'rehearse').focus();
}
function changeSpeaker(patch) {
  if (!preparing || presenting) return;
  try { deck = updateSpeaker(deck,selected,patch); }
  catch (error) { toast(error.message); renderEditor(); return; }
  stopPlayback();
  if (saveLocal()) {
    if ('notes' in patch) rehearsalUI.refreshScript();
    else stageUI();
  }
}
function renderEditor() {
  if (!deck) return;
  const slide = currentSlide();
  $('server-versions').replaceChildren();
  $('deck-title').value = deck.title; $('slide-title').value = slide.title; $('slide-body').value = slide.body; $('slide-notes').value = slide.notes;
  $('photo-open').textContent=slide.photo?(language==='zh'?'移動或替換圖片':'Move or replace photo'):(language==='zh'?'加入圖片':'Add photo');
  $('brand-open').dataset.locked=String(Boolean(deck.brand));
  $('brand-open').textContent=deck.brand?(language==='zh'?'已鎖定 · ':'Locked · ')+deck.brand.name:(language==='zh'?'設定品牌規範':'Brand standards');
  $('theme').disabled=Boolean(deck.brand);
  $('theme').value = deck.theme; $('duration').value = slide.duration;
  $('sync-deck').title = serverAvailable ? '' : t('serverNeeded');
  renderPreview(); updateUndo(); renderHistory();
  $('slide-title').disabled = Boolean(slide.image); $('slide-body').disabled = Boolean(slide.image);
  $('suggest-layout').hidden = fixedLayout(slide) || isFinalized(deck);
  $('suggest-layout').textContent = language === 'zh' ? '比較版型' : 'Compare layouts';
  $('sync-deck').hidden = STATIC_MODE;
  fillLayoutSelect($('layout'), slide, language, isFinalized(deck) ? [] : canvasLayouts(deck, selected, currentTheme()));
  $('slide-body').readOnly = Boolean(slide.design?.nativeData);
  $('edit-data').hidden = !slide.design?.nativeData || isFinalized(deck);
  const regions = slide.regions && !isFinalized(deck);
  const preview = $('preview');
  preview.onclick = null;
  $('author-fields').querySelector('.region-editor')?.remove();
  for (const id of ['slide-title','slide-body']) $(id).closest('label').hidden = Boolean(regions);
  if (regions) {
    clearTimeout(inputUndoTimer); inputUndoTimer = 0;
    const panel = regionEditor(preview, currentSlide, next => {
      if (!inputUndoTimer) remember();
      clearTimeout(inputUndoTimer);
      inputUndoTimer = window.setTimeout(() => { inputUndoTimer = 0; }, 700);
      if (!pendingSlideBase) pendingSlideBase = clone(deck);
      deck.slides[selected] = next;
      scheduleSave();
      renderPreview();
    }, language === 'zh');
    $('author-fields').prepend(panel);
  }
  if ($('convert-slide')) {
    $('convert-slide').hidden = !slide.image;
    $('convert-slide').textContent = language === 'zh' ? '抽取文字重新排版' : 'Reflow as text';
  }
  stageUI();
  if (!isFinalized(deck) && $('workflow')?.hidden) iconUI?.render();
  slideExportUI?.render();
}
async function api(path, options = {}, timeoutMs = 20000) {
  const controller = new AbortController(); const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(new URL(`./api/${path}`, location.href), { ...options, signal: options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal });
    if (!response.ok) { const error = new Error(response.status === 409 ? t('syncConflict') : t('networkError')); Object.assign(error, { status: response.status }); throw error; }
    return response;
  } finally { clearTimeout(timeout); }
}
let serverProbe;
async function probeServer() {
  if (STATIC_MODE) return;
  if (!['localhost','127.0.0.1','[::1]'].includes(location.hostname) && NAMESPACE === 'slides-helper') return;
  if (serverProbe) return serverProbe;
  serverProbe = (async () => {
    try {
      const health = await (await api('health')).json();
      serverAvailable = health.ok === true;
      visualImport = serverAvailable && health.visualImport === true;
    } catch { serverAvailable = false; visualImport = false; }
    $('connection').textContent = t(serverAvailable ? 'server' : 'local');
    slideExportUI?.render();
  })();
  try { await serverProbe; } finally { serverProbe = null; }
}
async function saveServer() {
  if (!serverAvailable) return toast(t('serverNeeded'));
  saveLocal();
  const button = $('sync-deck'), snapshot = clone(deck), id = snapshot.id;
  button.disabled = true;
  try {
    const response = await api(snapshot.revision ? `decks/${encodeURIComponent(id)}` : 'decks', { method: snapshot.revision ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snapshot) });
    const canonical = await response.json();
    const saved = validateDeck(canonical.deck || canonical);
    if (deck?.id === id) {
      const unchanged = JSON.stringify(deck) === JSON.stringify(snapshot);
      deck.revision = saved.revision;
      library[id] = { deck: clone(deck), modifiedAt: stamp(), dirty: !unchanged, storageRevision: library[id]?.storageRevision || 0 };
      persistDeckEntry(id);
    } else if (library[id]) { library[id].deck.revision = saved.revision; persistDeckEntry(id); }
    renderHistory(); toast(t('syncSuccess'));

  } catch (error) { toast(error.message); } finally { button.disabled = false; }
}
async function loadServerDecks() {
  if (!serverAvailable) { await probeServer(); if (!serverAvailable) return toast(t('serverNeeded')); }
  $('refresh-server').disabled = true;
  try {
    const payload = await (await api('decks')).json();
    for (const item of payload.decks) {
      const canonical = await (await api(`decks/${encodeURIComponent(item.id)}`)).json();
      const remote = validateDeck(canonical.deck || canonical), existing = library[remote.id];
      if (existing?.dirty && JSON.stringify(existing.deck) !== JSON.stringify(remote)) {
        if (existing.deck.revision === remote.revision) continue;
        remote.id = crypto.randomUUID(); remote.revision = 0; remote.title += language === 'zh' ? '（伺服器副本）' : ' (server copy)';
        toast(t('conflictCopy'));
      }
      library[remote.id] = { deck: remote, modifiedAt: stamp(), dirty: false, storageRevision: library[remote.id]?.storageRevision || 0 };
      persistDeckEntry(remote.id);
    }
    renderLibrary(); if (!payload.decks.length) toast(t('noServerDecks'));
  } catch (error) { toast(error.message); } finally { $('refresh-server').disabled = false; }
}
function download(blob, filename) {
  const url = URL.createObjectURL(blob), link = element('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function filename(extension) { return `${(deck.title || 'slides').replace(/[<>:"/\\|?*]/g, '_').split('').map(char => char.charCodeAt(0) < 32 ? '_' : char).join('').slice(0, 100)}.${extension}`; }
async function importFile(file) {
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) return toast(t('importLarge'));
  try {
    let candidate;
    if (/\.pptx$/i.test(file.name)) {
      if (!serverAvailable) await probeServer();
      if (!serverAvailable) return toast(t('serverNeeded'));
      const mode = visualImport ? await chooseImportMode(language === 'zh') : 'text';
      if (!mode) return;
      if (!visualImport && !await confirmAction(language === 'zh' ? '以可編輯文字匯入？' : 'Import editable text?', language === 'zh' ? '本機未安裝 LibreOffice。文字模式會保留標題、文字與講稿，但不保留原有圖片、圖表與版面。' : 'LibreOffice is not installed. Text mode preserves titles, text, and notes, but not original images, charts, or layout.', language === 'zh' ? '匯入文字' : 'Import text')) return;
      const progress = element('dialog'); progress.id = 'import-progress';
      const message = element('p', t('importWorking')); message.setAttribute('role', 'status');
      const cancel = element('button', t('cancel')); cancel.type = 'button'; cancel.id = 'import-cancel';
      const controller = new AbortController();
      cancel.addEventListener('click', () => controller.abort()); progress.addEventListener('cancel', () => controller.abort());
      progress.append(message, cancel); document.body.append(progress); progress.showModal();
      try { candidate = await (await api(`import/pptx?mode=${mode}`, { method: 'POST', headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }, body: file, signal: controller.signal }, visualImport ? 130000 : 20000)).json(); }
      finally { progress.close(); progress.remove(); }
      if (!visualImport) toast(language === 'zh' ? '已匯入標題、文字與講稿，並套用可編輯版型。' : 'Titles, text, and notes imported into editable layouts.');
    } else if (/\.(?:md|markdown|txt)$/i.test(file.name)) candidate = fromMarkdown(await file.text());
    else candidate = JSON.parse(await file.text());
    candidate = validateDeck(candidate.deck || candidate); candidate.id = crypto.randomUUID(); candidate.revision = 0;
    openDeck(candidate); saveLocal();
  } catch (error) { toast(error.name === 'AbortError' ? t('importCancelled') : error.status ? error.message : `${t('invalid')} ${error.message || ''}`); }
}
async function powerPointBlob(source) {
  if (STATIC_MODE) {
    const {browserPowerPoint} = await import('./browser-pptx.js');
    return browserPowerPoint(source);
  }
  const response = await api('export/pptx', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(source) }, 35000);
  return response.blob();
}
async function exportPptx() {
  if (!STATIC_MODE && !serverAvailable) return toast(t('serverNeeded'));
  if (!saveLocal()) return;
  const name = filename('pptx');
  $('export-pptx').disabled = true;
  try { download(await powerPointBlob(deck), name); }
  catch (error) { toast(error.message); } finally { $('export-pptx').disabled = false; }
}
function confirmAction(title, message, action = t('confirm')) {
  $('confirm-dialog').returnValue = ''; // Escape must never reuse a prior approval.
  $('confirm-dialog').querySelector('[value=confirm]').textContent = action;
  $('confirm-title').textContent = title; $('confirm-text').textContent = message;
  return new Promise(resolve => { const dialog = $('confirm-dialog'); dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true }); dialog.showModal(); });
}
function populateVoices() {
  voiceList = ('speechSynthesis' in window ? speechSynthesis.getVoices() : []).filter(voice => voice.localService);
  const previous = $('voice').value;
  $('voice').replaceChildren(...(voiceList.length ? voiceList.map(voice => { const option = element('option', `${voice.name} · ${voice.lang}`); option.value = voice.voiceURI; return option; }) : [element('option', t('noVoice'))]));
  if (voiceList.some(voice => voice.voiceURI === previous)) $('voice').value = previous;
  else { const preferred = voiceList.find(voice => voice.lang.startsWith(language === 'zh' ? 'zh' : 'en')); if (preferred) $('voice').value = preferred.voiceURI; }
  $('read-notes').disabled = !voiceList.length; $('live-read').disabled = !voiceList.length;
}
function stopSpeech() { speechGeneration++; readQueue = []; activeUtterance = null; window.speechSynthesis?.cancel(); }
function readNotes() {
  stopPlayback(); const notes = rehearsalUI?.current()?.script ?? currentSlide()?.notes;
  if (!notes?.trim()) return toast(t('noNotes'));
  const voice = voiceList.find(item => item.voiceURI === $('voice').value); if (!voice) return toast(t('noVoice'));
  // Short utterances avoid browser engines silently ending long speaker scripts.
  readQueue = notes.match(/[^。！？.!?\n]+[。！？.!?\n]?/g)?.flatMap(part => part.match(/[\s\S]{1,180}/g)) || [];
  const generation = speechGeneration;
  const next = () => {
    if (generation !== speechGeneration || !readQueue.length) return;
    activeUtterance = new SpeechSynthesisUtterance(readQueue.shift()); activeUtterance.voice = voice; activeUtterance.lang = voice.lang; activeUtterance.rate = Number($('speech-rate').value);
    activeUtterance.onend = next; activeUtterance.onerror = event => { if (!['interrupted','canceled'].includes(event.error)) toast(t('audioError')); };
    speechSynthesis.speak(activeUtterance);
  }; next();
}
function stopPlayback() { liveVoice?.stop(); stopSpeech(); rehearsalUI?.stop(); cancelAnimationFrame(replayFrame); replayFrame = 0; }
function tickTimer() {
  const seconds = elapsed + (timerPaused ? 0 : (performance.now() - timerStart) / 1000);
  $('elapsed').textContent = formatTime(seconds); const target = Number(rehearsalUI?.current()?.duration ?? currentSlide()?.duration) || 0;
  $('target').textContent = target ? `/ ${formatTime(target)}` : '';
  $('elapsed').parentElement.classList.toggle('over', target > 0 && seconds > target);
}
function resetTimer() { elapsed = 0; timerStart = performance.now(); timerPaused = false; $('timer-pause').textContent = t('pauseTimer'); tickTimer(); }
function present(practice) {
  if (!isFinalized(deck) || practice !== preparing || presenting || $('editor').hidden || !saveLocal()) return;
  stopPlayback();
  populateVoices();
  $('audience').hidden = practice;
  $('exit-presenter').textContent = t(practice ? 'endPractice' : 'exit');
  presenting = true; $('presenter').hidden = false; $('main').inert = true; document.querySelector('header').inert = true;
  document.body.style.overflow = 'hidden'; resetTimer(); clearInterval(timerInterval); timerInterval = window.setInterval(tickTimer, 200); renderLive(); $('exit-presenter').focus();
}
function exitPresenter() {
  liveVoice.release();continueVoice=false;
  stopPlayback(); finishTrack(); recording = false; drawingEnabled = false; clearInterval(timerInterval); timerInterval = 0;
  presenting = false; $('presenter').hidden = true; $('main').inert = false; document.querySelector('header').inert = false; document.body.style.overflow = '';
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  cancelAnimationFrame(broadcastFrame); broadcastFrame = 0;
  renderEditor(); $(preparing ? 'practice' : 'present').focus(); broadcast({ ended: true });
}
function renderLive() {
  if (!presenting) return;
  const slide = currentSlide(); renderSlide($('live-slide'), slide, currentTheme(), selected, deck.slides.length, deck.title);
  $('presenter-title').textContent = preparing ? t('privateRun') + ' · ' + deck.title : deck.title; $('live-notes').textContent = (rehearsalUI?.current()?.script ?? slide.notes) || t('notesPlaceholder');
  rehearsalUI?.liveRender();
  void liveVoice.render(deck,slide,rehearsalUI.current(),continueVoice);continueVoice=false;
  $('next-title').textContent = deck.slides[selected + 1] ? `${t('next')} · ${deck.slides[selected + 1].title}` : t('end');
  $('live-counter').textContent = `${selected + 1} / ${deck.slides.length}`;
  $('previous').disabled = selected === 0; $('next').disabled = selected === deck.slides.length - 1;
  drawTracks($('drawing'), slide.drawings); updateDrawingControls(); broadcast();
}
function navigate(delta) {
  const next = Math.max(0, Math.min(deck.slides.length - 1, selected + delta)); if (next === selected) return;
  finishTrack(); recording = false; stopPlayback(); selected = next; resetTimer(); renderLive();
}
function updateDrawingControls() {
  $('draw-toggle').setAttribute('aria-pressed', String(drawingEnabled)); $('drawing').style.pointerEvents = drawingEnabled ? 'auto' : 'none';
  $('drawing').style.cursor = drawingEnabled ? 'crosshair' : 'default';
  $('record-drawing').setAttribute('aria-pressed', String(recording)); $('record-drawing').textContent = t(recording ? 'recording' : 'record');
}
function point(event) {
  const rect = $('drawing').getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)), t: recording ? Math.min(1800000, Math.round(performance.now() - recordingStart)) : 0 };
}
function finishTrack() { if (activeTrack) { activeTrack = null; saveLocal(); } }
function replayDrawings() {
  stopPlayback(); const tracks = currentSlide().drawings || []; if (!tracks.length) return toast(t('noDrawings'));
  const total = Math.max(...tracks.map(track => track.points.at(-1)?.t || 0)); const start = performance.now();
  const frame = () => { const until = performance.now() - start; drawTracks($('drawing'), tracks, until); broadcast({ until }); if (until < total) replayFrame = requestAnimationFrame(frame); };
  frame();
}
function broadcast(extra = {}) {
  if (!deck || !channel || preparing || (!presenting && !extra.ended)) return;
  if (extra.ended) { channel.postMessage({type:'slide',ended:true}); return; }
  const slide = {...currentSlide(), notes:''};
  delete slide.sections;
  const ink=liveVoice?.snapshot();
  if(ink){slide.drawings=ink.drawings;extra.until=ink.until;}
  if (slide.regions) slide.regions = slide.regions.map(region => ({ ...region, original: region.text }));
  channel.postMessage({ type: 'slide', slide, theme: currentTheme(), index: selected, total: deck.slides.length, title: deck.title, ...extra });
}
function openAudience() {
  if (preparing || !presenting) return;
  const url = new URL(location.href); url.search = ''; url.searchParams.set('audience', sessionId);
  const popup = window.open(url, `${NAMESPACE}-${sessionId}`, 'popup,width=1280,height=720');
  if (!popup) toast(t('popupBlocked'));
}
function snapshot() {
  if (!deck) return;
  saveLocal();
  const entries = histories[deck.id] || []; entries.unshift({ savedAt: stamp(), deck: clone(deck) }); histories[deck.id] = entries.slice(0, 15);
  persistDocument(`history:${deck.id}`, histories[deck.id]); toast(t('snapshotSaved')); renderHistory();
}
function renderHistory() {
  if (!$('version-list') || !deck) return;
  const list = histories[deck.id] || [];
  $('version-list').replaceChildren(...(list.length ? list.map((entry, index) => { const option = element('option', `${new Date(entry.savedAt).toLocaleString(language === 'zh' ? 'zh-TW' : 'en-US')} · ${entry.deck.slides.length} ${t('slideCount')}`); option.value = String(index); return option; }) : [element('option', t('historyEmpty'))]));
  $('restore-version').disabled = !list.length;
  $('load-versions').disabled = !deck.revision || !serverAvailable;
  $('restore-server-version').disabled = !deck.revision || !$('server-versions').options.length;
}
function restoreSnapshot() {
  const item = histories[deck.id]?.[Number($('version-list').value)]; if (!item) return;
  remember(); restoredRevision = deck.revision; deck = clone(item.deck); deck.revision = restoredRevision; selected = 0; saveLocal(); renderEditor(); toast(t('restored'));
}
function addHistoryControls() {
  const aside = document.querySelector('.inspector'); aside.append(element('hr'));
  const label = element('label'), text = element('span', t('history')); text.dataset.i18n = 'history';
  const select = element('select'); select.id = 'version-list'; label.append(text, select);
  const save = element('button', t('snapshot')); save.id = 'save-version'; save.dataset.i18n = 'snapshot'; save.addEventListener('click', snapshot);
  const restore = element('button', t('restore')); restore.id = 'restore-version'; restore.dataset.i18n = 'restore'; restore.addEventListener('click', restoreSnapshot);
  const suggest = element('button', '', 'quiet'); suggest.id = 'suggest-layout';
  $('undo').before(suggest);
  suggest.addEventListener('click', () => {
    if (isFinalized(deck) || !flushSlideEdit()) return;
    const source = deck, index = selected;
    compareCanvasLayouts(deck, index, currentTheme(), language, slide => {
      if (deck === source && index === selected && !isFinalized(deck)) changeSlide(slide, {full:true});
    });
  });
  const convert = element('button', language === 'zh' ? '轉為可編輯排版' : 'Convert to editable layout'); convert.id = 'convert-slide'; convert.hidden = true;
  convert.addEventListener('click', () => { const slide = { ...currentSlide() }; delete slide.image; delete slide.regions; delete slide.lockedRegions; commitSlides(deck.slides.map((item, index) => index === selected ? slide : item), selected, { full: true }); });
  const remoteLabel = element('label'), remoteText = element('span', t('serverVersion')); remoteText.dataset.i18n = 'serverVersion';
  const remoteSelect = element('select'); remoteSelect.id = 'server-versions'; remoteLabel.append(remoteText, remoteSelect);
  const load = element('button', t('loadVersions')); load.id = 'load-versions'; load.dataset.i18n = 'loadVersions';
  load.addEventListener('click', async () => {
    if (!serverAvailable || !deck.revision) return toast(t('serverNeeded'));
    const id = deck.id; load.disabled = true;
    try { const result = await (await api(`decks/${encodeURIComponent(id)}/history`)).json();
      if (deck?.id !== id || isFinalized(deck) || $('editor').hidden) return;
      remoteSelect.replaceChildren(...result.history.map(item => { const option = element('option', `v${item.revision} · ${item.title}`); option.value = String(item.revision); return option; }));
      $('restore-server-version').disabled = !result.history.length;
    } catch (error) { toast(error.message); } finally { load.disabled = false; }
  });
  const restoreRemote = element('button', t('restoreServer')); restoreRemote.id = 'restore-server-version'; restoreRemote.dataset.i18n = 'restoreServer'; restoreRemote.disabled = true;
  restoreRemote.addEventListener('click', async () => {
    if (!deck.revision || !remoteSelect.value) return;
    const id = deck.id; snapshot(); restoreRemote.disabled = true;
    try { const result = await (await api(`decks/${encodeURIComponent(id)}/restore`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: deck.revision, targetRevision: Number(remoteSelect.value) }) })).json();
      if (deck?.id !== id || isFinalized(deck) || $('editor').hidden) return;
      remember(); deck = validateDeck(result.deck || result); selected = 0; saveLocal(); renderEditor(); toast(t('restored'));
    } catch (error) { toast(error.message); } finally { restoreRemote.disabled = false; }
  });
  aside.append(label, save, restore, remoteLabel, load, restoreRemote, convert);
  if (STATIC_MODE) remoteLabel.hidden = load.hidden = restoreRemote.hidden = true;
}
function wire(voiceSettings) {
  if(requestedLanguage())writeStorage(`${NAMESPACE}.language`,language);
  $('language').addEventListener('click', () => { language = language === 'zh' ? 'en' : 'zh'; writeStorage(`${NAMESPACE}.language`, language); applyLanguage(); });
  function startDeck(brand = undefined) {
    const draft = createDeck(t('newTitle'), themes[0]?.id || 'editorial');
    draft.slides[0].title = '';
    openDeck(brand ? validateDeck({...draft,brand}) : draft);
    saveLocal();
    $('slide-title').focus({preventScroll:true});
  }
  $('new-deck').addEventListener('click', () => startDeck());
  $('start-brand').addEventListener('click', () => {
    const sample=createDeck(language==='zh'?'品牌預覽':'Brand preview',themes[0]?.id||'editorial');
    sample.slides[0].body=language==='zh'?'確認標誌、色票與字級後，再開始編輯。':'Check artwork, colors and typography before drafting.';
    openBrand({deck:sample,index:0,theme:themes[0]||safeTheme(),themes,language,download,save:startDeck});
  });
  $('back').addEventListener('click', () => {
    if (!saveLocal()) return;
    leavePreparation();
    deck = null; selected = 0; clearTimeout(autosaveTimer);
    $('editor').hidden = true; $('library').hidden = false;
    renderLibrary(); window.scrollTo(0,0);
  });
  $('import-deck').addEventListener('click', () => $('file-input').click());
  $('file-input').addEventListener('change', () => {
    const file = $('file-input').files[0];
    $('file-input').value = '';
    void importFile(file);
  });
  $('markdown-open').addEventListener('click', () => $('markdown-dialog').showModal());
  $('markdown-create').addEventListener('click', () => { try { openDeck(fromMarkdown($('markdown-text').value)); saveLocal(); $('markdown-dialog').close(); } catch (error) { toast(error.message); } });
  $('refresh-server').addEventListener('click', loadServerDecks); $('sync-deck').addEventListener('click', saveServer);
  $('export-json').addEventListener('click', () => { saveLocal(); download(new Blob([JSON.stringify(deck)], { type: 'application/json' }), filename('json')); });
  $('export-pptx').addEventListener('click', exportPptx);
  $('print').addEventListener('click', async () => {
    if (!saveLocal()) return;
    $('print').disabled = true;
    try {
      const pages = deck.slides.map(() => element('div', null, 'print-page'));
      $('print-deck').replaceChildren(...pages);
      await Promise.all(pages.map((page, index) => renderSlide(page, deck.slides[index], currentTheme(), index, deck.slides.length, deck.title)));
      await Promise.all(Array.from($('print-deck').querySelectorAll('img')).map(image => image.decode()));
      window.print();
    } catch (error) { toast(error.message); }
    finally { $('print').disabled = false; }
  });
  for (const [id, key] of [['slide-title','title'],['slide-body','body'],['slide-notes','notes']]) {
    $(id).addEventListener('input', event => {
      if (isFinalized(deck)) {
        if (key === 'notes') changeSpeaker({notes:inputValue(event)});
        return;
      }
      if (key === 'body' && currentSlide().design?.nativeData) return;
      if (!inputUndoTimer) remember(); clearTimeout(inputUndoTimer); inputUndoTimer = window.setTimeout(() => { inputUndoTimer = 0; }, 700);
      if (!pendingSlideBase) pendingSlideBase = clone(deck);
      if (deck.workflow) deck.workflow.variants = [];
      currentSlide()[key] = inputValue(event); if (key === 'body') Object.assign(currentSlide(), updateSlideBody(currentSlide(), inputValue(event)));
      scheduleSave(); renderPreview();
    });
  }
  $('deck-title').addEventListener('input', event => { flushSlideEdit(); deck.title = inputValue(event); scheduleSave(); renderPreview(); });
  $('photo-open').onclick=()=>editPhoto(selected);
  $('brand-open').onclick=()=>editBrand(selected);
  $('theme').addEventListener('change', event => { if(deck.brand||isFinalized(deck))return; remember(); deck.theme = inputValue(event); saveLocal(); renderPreview(); });
  $('layout').addEventListener('focus', () => {
    fillLayoutSelect($('layout'), currentSlide(), language, canvasLayouts(deck, selected, currentTheme()));
  });
  $('layout').addEventListener('change', event => {
    const candidate = canvasLayouts(deck, selected, currentTheme()).find(item => item.key === inputValue(event));
    if (candidate) changeSlide(candidate.slide, {full:true});
    else renderEditor();
  });
  $('duration').addEventListener('change', event => { const duration = Math.max(0, Math.min(3600, Number(inputValue(event)) || 0)); $('duration').value = String(duration); changeSpeaker({ duration }); });
  $('add-slide').addEventListener('click', () => { const slides = [...deck.slides]; slides.splice(selected + 1, 0, { id: crypto.randomUUID(), layout: 'bullets', title: t('newSlide'), body: t('newBody'), notes: '', duration: 60, drawings: [] }); if (commitSlides(slides, selected + 1, { full: true })) $('slide-title').focus(); });
  $('duplicate-slide').addEventListener('click', () => { const slide = clone(currentSlide()), slides = [...deck.slides]; slide.id = crypto.randomUUID(); slides.splice(selected + 1, 0, slide); commitSlides(slides, selected + 1, { full: true }); });
  for (const [id, delta] of [['move-up', -1],['move-down', 1]]) $(String(id)).addEventListener('click', () => { const next = selected + Number(delta); if (next < 0 || next >= deck.slides.length) return; const slides = [...deck.slides]; [slides[selected], slides[next]] = [slides[next], slides[selected]]; commitSlides(slides, next, { full: true }); });
  $('remove-slide').addEventListener('click', async () => { if (deck.slides.length < 2) return toast(t('lastSlide')); if (!await confirmAction(t('removeTitle'), t('removeText'))) return; commitSlides(deck.slides.filter((_, index) => index !== selected), Math.min(selected, deck.slides.length - 2), { full: true }); });
  $('delete-deck').addEventListener('click', async () => {
    const deleting = { id: deck.id, revision: deck.revision, storageRevision: library[deck.id]?.storageRevision || 0 };
    if (!await confirmAction(t('deleteTitle'), t('deleteText'))) return;
    try {
      if (deleting.revision) { if (!serverAvailable) return toast(t('serverNeeded')); await api(`decks/${encodeURIComponent(deleting.id)}?revision=${deleting.revision}`, { method: 'DELETE' }); }
      clearTimeout(autosaveTimer); pendingDecks.delete(deleting.id);
      if (documents && !await deleteDeckRecord(documents, deleting.id, library[deleting.id]?.storageRevision || deleting.storageRevision)) return toast(t('tabConflict'));
      delete library[deleting.id]; delete histories[deleting.id];
      if (deck?.id === deleting.id) { deck = null; $('editor').hidden = true; $('library').hidden = false; }
      renderLibrary(); toast(t('deleted'));
    } catch (error) { toast(error.message); }
  });
  $('undo').addEventListener('click', () => undo()); $('redo').addEventListener('click', () => undo(true));
  $('read-notes').addEventListener('click', readNotes); $('stop-notes').addEventListener('click', stopSpeech);
  $('preview-deck').addEventListener('click', () => {
    if (!isFinalized(deck) && saveLocal()) workflowUI.preview(selected);
  });
  $('review-deck').addEventListener('click', () => {
    if (isFinalized(deck) || !saveLocal()) return;
    if (deck.workflow?.stage === 'outline') workflowUI.open();
    else workflowUI.review();
  });
  $('reopen-design').addEventListener('click', () => {
    if (!isFinalized(deck) || preparing) return;
    leavePreparation();
    deck = reopenWorkflow(deck);
    undoStack = []; redoStack = [];
    if (saveLocal()) { renderEditor(); $('slide-title').focus({preventScroll:true}); }
  });
  $('voice-open').addEventListener('click',async()=>{
    if(!isFinalized(deck)||presenting||document.querySelector('#voice-studio'))return;
    const id=deck.id;
    await deckWrites;
    if(deck?.id!==id||!isFinalized(deck)||presenting||document.querySelector('#voice-studio'))return;
    if(!documents)return toast(t('storageBlocked'));
    stopPlayback();
    openVoiceStudio({
      deck, voiceSettings, index:selected, section:rehearsalUI.current(), theme:currentTheme(), db:documents,
      tr:(zh,en)=>language==='zh'?zh:en, confirmAction, download, filename,
      local:!STATIC_MODE&&!document.querySelector('meta[name="storage-namespace"]'),
      projectVersion:async()=>{
        await deckWrites;
        if(deck?.id!==id||!library[id])throw new Error(t('tabConflict'));
        const {storageRevision,writeId}=library[id];
        return {id,storageRevision,writeId};
      },
      onScript:(index,slot,script)=>{
        if(deck?.id!==id)throw new Error(t('tabConflict'));
        const sections=deck.slides[index].sections;
        const patch=sections?.length?{sections:sections.map((s,i)=>i===slot?{...s,script}:s)}:{notes:script};
        deck=updateSpeaker(deck,index,patch);
        if(!saveLocal())throw new Error(t('saveError'));
        return deck;
      },
      onExit:index=>{selected=index;renderEditor();}
    });
  });
  $('rehearse').addEventListener('click', () => prepareTalk(true));
  $('end-rehearsal').addEventListener('click', () => prepareTalk(false));
  $('practice').addEventListener('click', () => present(true));
  $('present').addEventListener('click', () => present(false)); $('exit-presenter').addEventListener('click', exitPresenter);
  $('previous').addEventListener('click', () => navigate(-1)); $('next').addEventListener('click', () => navigate(1));
  $('fullscreen').addEventListener('click', () => { const action = document.fullscreenElement ? document.exitFullscreen() : $('presenter').requestFullscreen(); action?.catch(error => toast(error.message)); });
  $('audience').addEventListener('click', openAudience);
  $('timer-pause').addEventListener('click', () => { if (!timerPaused) elapsed += (performance.now() - timerStart) / 1000; else timerStart = performance.now(); timerPaused = !timerPaused; $('timer-pause').textContent = t(timerPaused ? 'resumeTimer' : 'pauseTimer'); tickTimer(); });
  $('timer-reset').addEventListener('click', resetTimer); $('live-read').addEventListener('click', readNotes); $('live-stop').addEventListener('click', stopSpeech);
  $('live-pause').addEventListener('click', () => { if (!window.speechSynthesis) return; if (speechSynthesis.paused) speechSynthesis.resume(); else speechSynthesis.pause(); });
  $('note-size').addEventListener('input', event => { $('live-notes').style.fontSize = `${inputValue(event)}px`; });
  $('draw-toggle').addEventListener('click', () => { liveVoice.stop();drawingEnabled = !drawingEnabled; finishTrack(); updateDrawingControls(); });
  $('record-drawing').addEventListener('click', () => { liveVoice.stop();finishTrack(); recording = !recording; if (recording) { recordingStart = performance.now(); drawingEnabled = true; toast(t('recordHint')); } else { saveLocal(); toast(t('recordSaved')); } updateDrawingControls(); });
  $('replay-drawing').addEventListener('click', replayDrawings);
  $('clear-drawing').addEventListener('click', () => { stopPlayback(); remember(); currentSlide().drawings = []; activeTrack = null; saveLocal(); drawTracks($('drawing'), []); broadcast(); });
  $('drawing').addEventListener('pointerdown', event => {
    if (!drawingEnabled) return;
    cancelAnimationFrame(replayFrame); const tracks = currentSlide().drawings ||= [];
    if (tracks.length >= 160) return toast(t('drawLimit'));
    activeTrack = { color: $('pen-color').value, width: 5, points: [point(event)] }; tracks.push(activeTrack);
    $('drawing').setPointerCapture(event.pointerId); event.preventDefault();
  });
  $('drawing').addEventListener('pointermove', event => {
    if (!activeTrack) return;
    if (currentSlide().drawings.reduce((sum, track) => sum + track.points.length, 0) >= 20000) { finishTrack(); toast(t('drawLimit')); return; }
    activeTrack.points.push(point(event)); drawTracks($('drawing'), currentSlide().drawings);
    if (!broadcastFrame) broadcastFrame = requestAnimationFrame(() => { broadcastFrame = 0; broadcast(); });
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) $('drawing').addEventListener(event, finishTrack);
  window.addEventListener('keydown', event => {
    const typing = event.target instanceof HTMLElement && (['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName) || event.target.isContentEditable);
    if (presenting) {
      if (event.key === 'Escape') { exitPresenter(); return; }
      if (typing) return;
      if (['ArrowRight','ArrowDown','PageDown',' ','j','J'].includes(event.key)) { event.preventDefault(); navigate(1); }
      else if (['ArrowLeft','ArrowUp','PageUp','k','K'].includes(event.key)) { event.preventDefault(); navigate(-1); }
      else if (event.key.toLowerCase() === 'f') $('fullscreen').click();
    } else if (deck && !$('editor').hidden && !document.querySelector('dialog[open]') && !typing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); undo(event.shiftKey); }
  });
  window.addEventListener('pagehide', () => {
    liveVoice?.release();stopPlayback(); clearInterval(timerInterval); channel?.close();
    try { workflowUI?.flushEdits(); } catch (error) { toast(error.message); }
    if (pendingSlideBase) saveLocal();
    if (!documents) return;
    const ids = new Set(pendingDecks);
    if (activeWrite) ids.add(activeWrite.id);
    checkpointDecks(documents, [...ids].map(id => library[id]).filter(Boolean), activeWrite, recoveryStore);
  });
  window.addEventListener('offline', () => toast(t('offline')));
  if ('speechSynthesis' in window) speechSynthesis.addEventListener('voiceschanged', () => { if (preparing || presenting) populateVoices(); });
}
async function initAudience() {
  document.body.className = 'audience-mode';
  const stage = element('div'); stage.id = 'audience-stage';
  const slide = element('div', null, 'slide-frame'); slide.id = 'audience-slide';
  const canvas = element('canvas'); canvas.width = 1600; canvas.height = 900;
  const waiting = element('p', `${t('audienceWait')} ${t('audienceHint')}`, 'audience-wait');
  stage.append(slide, canvas); document.body.replaceChildren(stage, waiting); stage.hidden = true;
  try { channel = new BroadcastChannel(`${NAMESPACE}-${audienceId}`); } catch { waiting.textContent = 'This browser does not support audience synchronization.'; return; }
  let activeId,tracks;
  channel.onmessage = event => {
    const data = event.data;
    if(data?.type==='voice-time'&&activeId===data.id&&Number.isFinite(data.until)){
      drawTracks(canvas,tracks,data.until);return;
    }
    if (data?.type !== 'slide') return;
    if (data.ended) { activeId=null;tracks=[];waiting.hidden = false; stage.hidden = true; return; }
    try { const safe = validateDeck({ schemaVersion: 1, id: 'audience', title: data.title, theme: data.theme?.id || 'editorial', brand:data.theme?.brand, revision: 0, slides: [data.slide] });
      activeId=safe.slides[0].id;tracks=safe.slides[0].drawings;
      renderSlide(slide, safe.slides[0], brandTheme(data.theme,safe.brand), data.index, data.total, safe.title); drawTracks(canvas, safe.slides[0].drawings, data.until ?? Infinity); waiting.hidden = true; stage.hidden = false;
    } catch { /* Ignore malformed same-origin window messages. */ }
  };
  channel.postMessage({ type: 'ready' });
  window.addEventListener('keydown', event => { if (event.key.toLowerCase() === 'f') { const action = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); action?.catch(() => {}); } });
  window.addEventListener('pagehide', () => channel.close());
}
async function init() {
  if (audienceId) return initAudience();
  try { documents = await openDocumentStore(NAMESPACE); } catch { toast(t('storageBlocked')); }
  if (documents) {
    try { recoveryStore = await openDocumentStore(NAMESPACE + '.recovery'); }
    catch { toast(t('storageBlocked')); }
    await recoverDecks(documents, t('conflictSuffix'), recoveryStore);
  }
  const records = documents ? await readDeckRecords(documents) : [];
  if (records.length) $('save-state').textContent = t('saved');
  const migrated = documents ? await readDocument(documents, 'format:per-deck-v1') : false;
  const legacy = migrated ? {} : ((documents ? await readDocument(documents, STORAGE) : null) || readStorage(STORAGE, {}));
  const stored = { ...legacy, ...Object.fromEntries(records.map(entry => [entry.deck.id, entry])) };
  for (const [id, entry] of Object.entries(stored)) { try { library[id] = { ...entry, deck: validateDeck(entry.deck) }; } catch { /* A damaged record must not prevent access to other saved decks. */ } }
  if (!migrated) histories = (documents ? await readDocument(documents, HISTORY) : null) || readStorage(HISTORY, {});
  if (documents && !migrated) {
    const saved = new Set(records.map(entry => entry.deck.id));
    for (const id of Object.keys(library)) {
      histories[id] = await readDocument(documents, `history:${id}`) || histories[id] || [];
      if (!saved.has(id)) { const result = await saveDeckRecord(documents, library[id], t('conflictSuffix')); library[id].storageRevision = result.entry.storageRevision; }
      if (histories[id].length) await writeDocument(documents, `history:${id}`, histories[id]);
    }
    await writeDocument(documents, 'format:per-deck-v1', true);
  }
  const resources = await Promise.allSettled(['themes','examples'].map(async name => {
    const response = await fetch(`./templates/${name}.json`, {signal: AbortSignal.timeout(12000)});
    if (!response.ok) throw new Error(response.statusText);
    return response.json();
  }));
  themes = resources[0].status === 'fulfilled' && Array.isArray(resources[0].value) ? resources[0].value : [safeTheme()];
  examples = resources[1].status === 'fulfilled' && Array.isArray(resources[1].value) ? resources[1].value : [];
  addHistoryControls();
  const pageHistory=setupPageHistory({database:documents,getDeck:currentDeck,getTheme:currentTheme,getSelected:()=>selected,getLanguage:()=>language,waitForSave:()=>deckWrites,restore:(slides,index)=>commitSlides(slides,index,{full:true}),notify:toast});
  slideExportUI = setupSlideExport({getDeck:currentDeck,getSelected:()=>selected,powerPointBlob,download,filename,available:()=>STATIC_MODE||serverAvailable,notify:toast,getLanguage:()=>language});
  setupEditions({getDeck:currentDeck,getLanguage:()=>language,getTheme:currentTheme,onCreate:candidate=>{openDeck(candidate);return saveLocal();},notify:toast});
  liveVoice=setupLiveVoice({
    db:documents,tr:(zh,en)=>language==='zh'?zh:en,canvas:$('drawing'),announce:broadcast,
    reset:()=>{stopSpeech();rehearsalUI.stop();cancelAnimationFrame(replayFrame);finishTrack();recording=false;drawingEnabled=false;updateDrawingControls();},
    sendTime:until=>{if(presenting&&!preparing)channel?.postMessage({type:'voice-time',id:currentSlide().id,until});},
    advance:()=>{
      const sections=currentSlide().sections||[],i=sections.indexOf(rehearsalUI.current());
      if(i>=0&&i+1<sections.length){continueVoice=true;rehearsalUI.choose(i+1);}
      else if(selected+1<deck.slides.length){continueVoice=true;navigate(1);}
    }
  });
  rehearsalUI = setupRehearsal({ onAudioPlay:()=>{stopSpeech();liveVoice.stop();}, getSlide: currentSlide, getLanguage: () => language, update: changeSpeaker, onSectionChange: () => { stopPlayback(); if (presenting) { resetTimer(); renderLive(); } }, notify: toast });
  iconUI = setupIcons({ getSlide: currentSlide, getLanguage: () => language, update: patch => changeSlide(patch, { full: true }), notify: toast });
  const externalServices = !document.querySelector('meta[name="external-services"][content="disabled"]');
  const briefStore=await openBriefStore(documents,NAMESPACE,()=>toast(t('saveError')));
  const direct = Boolean(document.querySelector('meta[name="direct-ai"][content="enabled"]'));
  const cloudAI = direct || externalServices || Boolean(document.querySelector('meta[name="free-ai"][content="enabled"]'));
  const aiSettings = cloudAI ? setupAISettings({getLanguage:()=>language,direct,staticMode:STATIC_MODE}) : null;
  workflowUI = setupWorkflow({ aiSettings,editBrand,editPhoto,pageHistory,quickStart:()=>quickStart, openExport: slideExportUI.open, download, getLibrary:sortedDecks, getExamples: () => examples, canRender: () => visualImport, briefStore, externalServices: cloudAI && !STATIC_MODE, notebooksEnabled: externalServices, getThemes: () => themes, selectSlide: index => {
      selected = index; renderEditor();
      $('preview').scrollIntoView({block:'center'});
    },
    onFinalized: () => { selected = 0; renderEditor(); window.scrollTo(0,0); $('rehearse').focus({preventScroll:true}); }, getDeck: currentDeck, getSelected: () => selected, getTheme: currentTheme, getLanguage: () => language, available: () => serverAvailable, iconUI,
    notify: toast, commit: candidate => { if(candidate.id === deck?.id) remember(); else { selected = 0; undoStack = []; redoStack = []; } deck = validateDeck(candidate); selected = Math.min(selected, deck.slides.length - 1); saveLocal(); renderEditor(); }
  });
  quickStart=setupQuickStart({
    themes, getLibrary:sortedDecks, namespace:NAMESPACE, getLanguage:()=>language, notify:toast,
    start:(draft,index)=>{
      openDeck(draft);
      selected=index;
      if(!saveLocal())return false;
      workflowUI.open();
      window.scrollTo(0,0);
      return true;
    }
  });
  if (cloudAI && !STATIC_MODE) setupGeneration({ aiSettings,onWorkflow: () => workflowUI.open(), translate: t, getDeck: currentDeck, getTheme: () => deck?.theme || themes[0]?.id || 'editorial', onComplete: candidate => { openDeck(validateDeck(candidate)); saveLocal(); }, beforeRevise: snapshot, notify: toast, available: () => serverAvailable });
  else if (!cloudAI) {
    const notice = element('p', t('externalDisabled'), 'small');
    notice.dataset.i18n = 'externalDisabled';
    document.querySelector('.intro-copy').after(notice);
  }
  wire(direct&&!STATIC_MODE?aiSettings:null);
  applyLanguage();
  for (const id of ['new-deck','start-brand','language','import-deck','markdown-open']) $(id).removeAttribute('disabled');
  $('library').inert = false;
  $('library').removeAttribute('aria-busy');
  if ($('file-input').files.length) $('file-input').dispatchEvent(new Event('change'));
  if (STATIC_MODE) {
    for (const id of ['sync-deck', 'refresh-server']) { const button = /** @type {HTMLButtonElement} */ ($(id)); button.disabled = true; button.title = t('serverNeeded'); button.setAttribute('aria-describedby', 'server-help'); }
    const help = element('p', t('serverNeeded'), 'small'); help.id = 'server-help'; help.dataset.i18n = 'serverNeeded'; document.querySelector('.inspector').append(help);
  }
  try { channel = new BroadcastChannel(`${NAMESPACE}-${sessionId}`); channel.onmessage = event => { if (event.data?.type === 'ready') broadcast(); }; } catch { /* Editing and presenting still work without a second window. */ }
  const example=samplesFor(language).find(item=>location.hash==='#'+item.id);
  if(example&&!deck){
    history.replaceState(null,'',location.pathname+location.search);
    const available=()=>!deck&&!$('library').hidden;
    try{
      const sample=await loadSample(example);
      if(!available())return probeServer();
      sample.id=crypto.randomUUID();
      try{
        const entry=await createNarratedCopy(documents,sample,example.folder,available);
        if(entry){
          library[sample.id]=entry;
          if(available())openDeck(sample);
        }
      }catch{
        if(available()){
          openDeck(sample);saveLocal();
          toast(language==='zh'?'已開啟投影片，未能複製配音。':'Slides opened without narration. Could not copy the audio.');
        }
      }
    }catch{toast(language==='zh'?'無法開啟範例。請重試。':'Could not open the sample. Please retry.');}
  }
  await probeServer();
}
init().catch(error => toast(error.message));
