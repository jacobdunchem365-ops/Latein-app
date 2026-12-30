(() => {
  'use strict';

  const STORAGE_KEY = 'latein_trainer_v1';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 23;

  // Lazy CDN script loader for browser-based OCR & PDF extraction
  const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Bibliothek konnte nicht geladen werden (Internet nötig).'));
      document.head.appendChild(s);
    });
  }

  function uid() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return `id_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.sets)) {
          return {
            sets: parsed.sets,
            settings: {
              theme: ['system', 'light', 'dark'].includes(parsed?.settings?.theme) ? parsed.settings.theme : 'system',
              accent: ['slate', 'sage', 'terracotta', 'mono'].includes(parsed?.settings?.accent) ? parsed.settings.accent : 'slate',
            },
          };
        }
      }
    } catch (_) {
      // ignore corrupted storage
    }
    return {
      sets: [],
      settings: { theme: 'system', accent: 'slate' },
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      showToast('Speichern fehlgeschlagen');
    }
  }

  // App state
  let state = loadState();
  let currentSetId = null;
  let editingSetId = null;
  let editingWordId = null;
  let deleteConfirmTimer = null;
  let toastTimer = null;
  let previewPairs = [];

  // Study session state
  let studyMode = 'flashcards'; // 'flashcards' | 'choice' | 'quiz'
  let studyDir = 'la-de'; // 'la-de' | 'de-la'
  let studyQueue = [];
  let studyTotal = 0;
  let studyDoneCount = 0;
  let studyCorrectCount = 0;
  let cardRevealed = false;
  let quizAnswered = false;
  let choiceAnswered = false;

  const el = {
    themeColorMeta: document.getElementById('themeColorMeta'),
    homeView: document.getElementById('homeView'),
    setView: document.getElementById('setView'),
    studyView: document.getElementById('studyView'),

    menuBtn: document.getElementById('menuBtn'),
    homeRingProgress: document.getElementById('homeRingProgress'),
    homePercent: document.getElementById('homePercent'),
    homeHeadline: document.getElementById('homeHeadline'),
    homeStats: document.getElementById('homeStats'),
    statSets: document.getElementById('statSets'),
    statWords: document.getElementById('statWords'),
    statMastered: document.getElementById('statMastered'),
    setList: document.getElementById('setList'),
    homeEmpty: document.getElementById('homeEmpty'),
    addSetBtn: document.getElementById('addSetBtn'),

    backHomeBtn: document.getElementById('backHomeBtn'),
    setDetailTitle: document.getElementById('setDetailTitle'),
    setDetailSub: document.getElementById('setDetailSub'),
    editSetBtn: document.getElementById('editSetBtn'),
    setProgressText: document.getElementById('setProgressText'),
    setProgressPct: document.getElementById('setProgressPct'),
    setProgressFill: document.getElementById('setProgressFill'),
    startFlashcardsBtn: document.getElementById('startFlashcardsBtn'),
    startChoiceBtn: document.getElementById('startChoiceBtn'),
    startQuizBtn: document.getElementById('startQuizBtn'),
    studyHardOnlyBtn: document.getElementById('studyHardOnlyBtn'),
    hardCount: document.getElementById('hardCount'),
    openImportBtn: document.getElementById('openImportBtn'),
    wordList: document.getElementById('wordList'),
    setEmpty: document.getElementById('setEmpty'),
    emptyAddWordsBtn: document.getElementById('emptyAddWordsBtn'),

    exitStudyBtn: document.getElementById('exitStudyBtn'),
    studyTitle: document.getElementById('studyTitle'),
    studyCounter: document.getElementById('studyCounter'),
    toggleDirBtn: document.getElementById('toggleDirBtn'),
    studyProgressFill: document.getElementById('studyProgressFill'),
    flashcardStage: document.getElementById('flashcardStage'),
    flashcardBtn: document.getElementById('flashcardBtn'),
    flashcardInner: document.getElementById('flashcardInner'),
    cardFrontLabel: document.getElementById('cardFrontLabel'),
    cardFrontWord: document.getElementById('cardFrontWord'),
    cardFrontExtra: document.getElementById('cardFrontExtra'),
    cardBackLabel: document.getElementById('cardBackLabel'),
    cardBackWord: document.getElementById('cardBackWord'),
    cardBackExtra: document.getElementById('cardBackExtra'),
    ratingRow: document.getElementById('ratingRow'),
    quizStage: document.getElementById('quizStage'),
    quizSideLabel: document.getElementById('quizSideLabel'),
    quizMainWord: document.getElementById('quizMainWord'),
    quizExtra: document.getElementById('quizExtra'),
    quizForm: document.getElementById('quizForm'),
    quizInput: document.getElementById('quizInput'),
    quizFeedback: document.getElementById('quizFeedback'),
    quizSubmitBtn: document.getElementById('quizSubmitBtn'),
    choiceStage: document.getElementById('choiceStage'),
    choiceSideLabel: document.getElementById('choiceSideLabel'),
    choiceMainWord: document.getElementById('choiceMainWord'),
    choiceExtra: document.getElementById('choiceExtra'),
    choiceList: document.getElementById('choiceList'),
    choiceNextBtn: document.getElementById('choiceNextBtn'),
    studyDone: document.getElementById('studyDone'),
    studyDoneSummary: document.getElementById('studyDoneSummary'),
    studyRestartBtn: document.getElementById('studyRestartBtn'),
    studyBackToSetBtn: document.getElementById('studyBackToSetBtn'),

    setEditorOverlay: document.getElementById('setEditorOverlay'),
    setEditorTitle: document.getElementById('setEditorTitle'),
    closeSetEditorBtn: document.getElementById('closeSetEditorBtn'),
    setForm: document.getElementById('setForm'),
    setNameInput: document.getElementById('setNameInput'),
    setNoteInput: document.getElementById('setNoteInput'),
    deleteSetBtn: document.getElementById('deleteSetBtn'),

    importOverlay: document.getElementById('importOverlay'),
    closeImportBtn: document.getElementById('closeImportBtn'),
    importTabs: document.getElementById('importTabs'),
    tabScan: document.getElementById('tabScan'),
    tabPaste: document.getElementById('tabPaste'),
    tabManual: document.getElementById('tabManual'),
    cameraScanBtn: document.getElementById('cameraScanBtn'),
    fileScanBtn: document.getElementById('fileScanBtn'),
    cameraInput: document.getElementById('cameraInput'),
    fileScanInput: document.getElementById('fileScanInput'),
    scanStatus: document.getElementById('scanStatus'),
    scanStatusText: document.getElementById('scanStatusText'),
    scanProgressFill: document.getElementById('scanProgressFill'),
    scanPreviewWrap: document.getElementById('scanPreviewWrap'),
    scanPreviewCount: document.getElementById('scanPreviewCount'),
    scanPreviewList: document.getElementById('scanPreviewList'),
    addBlankPreviewBtn: document.getElementById('addBlankPreviewBtn'),
    confirmScanBtn: document.getElementById('confirmScanBtn'),
    pasteInput: document.getElementById('pasteInput'),
    importPasteBtn: document.getElementById('importPasteBtn'),
    manualWordForm: document.getElementById('manualWordForm'),
    manualLatinInput: document.getElementById('manualLatinInput'),
    manualExtraInput: document.getElementById('manualExtraInput'),
    manualGermanInput: document.getElementById('manualGermanInput'),

    editWordOverlay: document.getElementById('editWordOverlay'),
    closeEditWordBtn: document.getElementById('closeEditWordBtn'),
    editWordForm: document.getElementById('editWordForm'),
    editLatinInput: document.getElementById('editLatinInput'),
    editExtraInput: document.getElementById('editExtraInput'),
    editGermanInput: document.getElementById('editGermanInput'),
    deleteWordBtn: document.getElementById('deleteWordBtn'),

    menuOverlay: document.getElementById('menuOverlay'),
    closeMenuBtn: document.getElementById('closeMenuBtn'),
    themeSelector: document.getElementById('themeSelector'),
    accentSelector: document.getElementById('accentSelector'),
    exportBackupBtn: document.getElementById('exportBackupBtn'),
    importBackupBtn: document.getElementById('importBackupBtn'),
    backupFileInput: document.getElementById('backupFileInput'),

    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toastMessage'),
  };

  function getCurrentSet() {
    return state.sets.find((s) => s.id === currentSetId) || null;
  }

  function applyAppearance() {
    const root = document.documentElement;
    root.setAttribute('data-theme', state.settings.theme);
    root.setAttribute('data-accent', state.settings.accent);
    const isDark = state.settings.theme === 'dark' ||
      (state.settings.theme === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    el.themeColorMeta.setAttribute('content', isDark ? '#111211' : '#F7F7F5');

    el.themeSelector.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.theme === state.settings.theme);
    });
    el.accentSelector.querySelectorAll('.swatch').forEach((b) => {
      b.classList.toggle('active', b.dataset.accent === state.settings.accent);
    });
  }

  function showView(viewName) {
    el.homeView.hidden = viewName !== 'home';
    el.setView.hidden = viewName !== 'set';
    el.studyView.hidden = viewName !== 'study';
    window.scrollTo(0, 0);
  }

  function showToast(msg) {
    clearTimeout(toastTimer);
    el.toastMessage.textContent = msg;
    el.toast.hidden = false;
    toastTimer = setTimeout(() => { el.toast.hidden = true; }, 2400);
  }

  // Rendering Home
  function renderHome() {
    applyAppearance();
    const sets = state.sets;
    const totalWords = sets.reduce((sum, s) => sum + (s.words?.length || 0), 0);
    const masteredWords = sets.reduce((sum, s) => sum + (s.words || []).filter((w) => w.status === 'good').length, 0);
    const pct = totalWords === 0 ? 0 : Math.round((masteredWords / totalWords) * 100);

    el.homeRingProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - pct / 100));
    el.homePercent.textContent = `${pct}%`;
    el.statSets.textContent = String(sets.length);
    el.statWords.textContent = String(totalWords);
    el.statMastered.textContent = String(masteredWords);

    if (sets.length === 0) {
      el.homeHeadline.textContent = 'Bereit zum Lernen';
      el.homeStats.textContent = 'Erstelle deinen ersten Bereich';
    } else if (totalWords === 0) {
      el.homeHeadline.textContent = 'Fast startklar';
      el.homeStats.textContent = 'Füge Vokabeln per Foto, PDF oder Text hinzu';
    } else if (pct === 100) {
      el.homeHeadline.textContent = 'Top vorbereitet!';
      el.homeStats.textContent = `Alle ${totalWords} Vokabeln sitzen`;
    } else {
      el.homeHeadline.textContent = 'Weiter so';
      el.homeStats.textContent = `${masteredWords} von ${totalWords} Vokabeln sicher`;
    }

    el.setList.innerHTML = '';
    if (sets.length === 0) {
      el.homeEmpty.hidden = false;
      return;
    }
    el.homeEmpty.hidden = true;

    sets.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).forEach((set) => {
      const words = set.words || [];
      const done = words.filter((w) => w.status === 'good').length;
      const setPct = words.length === 0 ? 0 : Math.round((done / words.length) * 100);

      const li = document.createElement('li');
      li.className = 'set-card';
      li.innerHTML = `
        <div class="set-card-top">
          <div>
            <h3 class="set-card-title">${escapeHTML(set.name)}</h3>
            ${set.note ? `<p class="set-card-note">${escapeHTML(set.note)}</p>` : ''}
          </div>
          <span class="set-card-count">${words.length} ${words.length === 1 ? 'Wort' : 'Wörter'}</span>
        </div>
        <div class="set-card-progress">
          <div class="progress-track"><div class="progress-fill" style="width:${setPct}%"></div></div>
          <div class="set-card-meta">
            <span>${done} von ${words.length} sicher</span>
            <span>${setPct}%</span>
          </div>
        </div>
      `;
      li.addEventListener('click', () => {
        currentSetId = set.id;
        renderSetDetail();
        showView('set');
      });
      el.setList.appendChild(li);
    });
  }

  // Rendering Set Detail
  function renderSetDetail() {
    const set = getCurrentSet();
    if (!set) {
      showView('home');
      renderHome();
      return;
    }
    const words = set.words || [];
    const done = words.filter((w) => w.status === 'good').length;
    const hard = words.filter((w) => w.status === 'again' || w.status === 'unsure').length;
    const pct = words.length === 0 ? 0 : Math.round((done / words.length) * 100);

    el.setDetailTitle.textContent = set.name;
    el.setDetailSub.textContent = set.note || `${words.length} ${words.length === 1 ? 'Vokabel' : 'Vokabeln'}`;
    el.setProgressText.textContent = `${done} von ${words.length} sicher`;
    el.setProgressPct.textContent = `${pct}%`;
    el.setProgressFill.style.width = `${pct}%`;

    el.startFlashcardsBtn.disabled = words.length === 0;
    el.startChoiceBtn.disabled = words.length === 0;
    el.startQuizBtn.disabled = words.length === 0;
    el.studyHardOnlyBtn.hidden = hard === 0;
    el.hardCount.textContent = String(hard);

    el.wordList.innerHTML = '';
    if (words.length === 0) {
      el.setEmpty.hidden = false;
      return;
    }
    el.setEmpty.hidden = true;

    words.forEach((word) => {
      const li = document.createElement('li');
      li.className = 'word-item';
      const statusClass = word.status || 'new';
      li.innerHTML = `
        <div class="word-copy">
          <p class="word-latin">${escapeHTML(word.latin)}${word.extra ? `<span class="word-extra">${escapeHTML(word.extra)}</span>` : ''}</p>
          <p class="word-german">${escapeHTML(word.german)}</p>
        </div>
        <span class="status-dot ${statusClass}" title="${statusClass}"></span>
      `;
      li.addEventListener('click', () => openEditWord(word.id));
      el.wordList.appendChild(li);
    });
  }

  // Set Editor
  function resetDeleteBtn(btn) {
    clearTimeout(deleteConfirmTimer);
    btn.classList.remove('confirming');
    btn.textContent = 'Löschen';
  }

  function openSetEditor(id = null) {
    editingSetId = id;
    resetDeleteBtn(el.deleteSetBtn);
    if (id) {
      const set = state.sets.find((s) => s.id === id);
      if (!set) return;
      el.setEditorTitle.textContent = 'Bereich bearbeiten';
      el.setNameInput.value = set.name;
      el.setNoteInput.value = set.note || '';
      el.deleteSetBtn.hidden = false;
    } else {
      el.setEditorTitle.textContent = 'Neuer Bereich';
      el.setNameInput.value = '';
      el.setNoteInput.value = '';
      el.deleteSetBtn.hidden = true;
    }
    el.setEditorOverlay.hidden = false;
    setTimeout(() => el.setNameInput.focus(), 60);
  }

  function handleSaveSet(e) {
    e.preventDefault();
    const name = el.setNameInput.value.trim();
    if (!name) {
      el.setNameInput.focus();
      showToast('Bitte gib einen Namen ein');
      return;
    }
    const note = el.setNoteInput.value.trim();

    if (editingSetId) {
      const set = state.sets.find((s) => s.id === editingSetId);
      if (set) {
        set.name = name;
        set.note = note;
      }
      saveState();
      el.setEditorOverlay.hidden = true;
      renderSetDetail();
      renderHome();
      showToast('Gespeichert');
    } else {
      const newSet = { id: uid(), name, note, createdAt: Date.now(), words: [] };
      state.sets.push(newSet);
      saveState();
      el.setEditorOverlay.hidden = true;
      currentSetId = newSet.id;
      renderHome();
      renderSetDetail();
      showView('set');
      showToast('Bereich angelegt');
    }
  }

  function handleDeleteSet() {
    if (!editingSetId) return;
    if (!el.deleteSetBtn.classList.contains('confirming')) {
      el.deleteSetBtn.classList.add('confirming');
      el.deleteSetBtn.textContent = 'Wirklich löschen?';
      deleteConfirmTimer = setTimeout(() => resetDeleteBtn(el.deleteSetBtn), 3000);
      return;
    }
    state.sets = state.sets.filter((s) => s.id !== editingSetId);
    saveState();
    el.setEditorOverlay.hidden = true;
    currentSetId = null;
    renderHome();
    showView('home');
    showToast('Bereich gelöscht');
  }

  // Clean common OCR artifacts before parsing
  function normalizeOCRText(raw) {
    return String(raw || '')
      .replace(/\r/g, '\n')
      .replace(/[\u00A0\u2007\u202F]/g, ' ')
      .replace(/[«»„“”]/g, '"')
      .replace(/[•▪◦●■□▸►]/g, '')
      .replace(/[—–―]/g, '–')
      .replace(/\u00AD/g, '') // soft hyphen
      .replace(/([a-zA-ZäöüÄÖÜß])-\n([a-zäöüß])/g, '$1$2') // join hyphenated line breaks
      .replace(/[ \t]+\n/g, '\n');
  }

  // Detect smart boundary between Latin (with optional Stammformen/Genus) and German
  function splitLatinGermanSmart(line) {
    // 1. Explicit column / delimiter separators
    if (line.includes('\t')) {
      const parts = line.split('\t').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) return [parts[0], parts.slice(1).join(', ')];
    }
    if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) return [parts[0], parts.slice(1).join(', ')];
    }
    if (line.includes(';')) {
      const parts = line.split(';').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) return [parts[0], parts.slice(1).join('; ')];
    }
    if (/\s+[-–=]\s+/.test(line)) {
      const parts = line.split(/\s+[-–=]\s+/);
      if (parts.length >= 2 && parts[0].trim() && parts.slice(1).join(' - ').trim()) {
        return [parts[0].trim(), parts.slice(1).join(' - ').trim()];
      }
    }
    if (/\s{2,}/.test(line)) {
      const parts = line.split(/\s{2,}/).map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2) return [parts[0], parts.slice(1).join(', ')];
    }

    // 2. Right after Latin grammar markers (genus, part of speech, case hint)
    const grammarRegex = /^(.+?(?:\(\s*\+\s*(?:Gen|Dat|Akk|Abl)\.?\s*\)|\b(?:m|f|n|Pl|Sg|Adv|Präp|Konj|Adj|Pron|Num|Interj)\.?))\s+(.+)$/i;
    const gm = line.match(grammarRegex);
    if (gm && gm[1].trim().length >= 2 && gm[2].trim().length >= 2) {
      return [gm[1].trim(), gm[2].trim()];
    }

    // 3. Before a clear German clue / article word (when single-space collapsed)
    const germanStartRegex = /^(.+?)\s+((?:der|die|das|ein|eine|einer|eines|einen|nicht|auch|aber|und|oder|sich|jdn\.|jdm\.|jds\.|etw\.|zu|mit|von|aus|auf|für|über|unter|nach|vor|bei|durch|gegen|ohne|um|in|an|es|er|sie|wir|ihr|ich|du)\b.+)$/i;
    const dm = line.match(germanStartRegex);
    if (dm && dm[1].trim().length >= 2 && dm[2].trim().length >= 2) {
      // Avoid splitting a Latin phrase starting with short preposition like "in"
      if (!/^\s*$/.test(dm[1]) && dm[1].trim().split(/\s+/).length <= 5) {
        return [dm[1].trim(), dm[2].trim()];
      }
    }

    // 4. After Latin verb/noun comma chain (e.g. "amare, amo, amavi lieben")
    const commaChain = line.match(/^([a-zA-ZāēīōūĀĒĪŌŪ.,\s]+,\s*[a-zA-ZāēīōūĀĒĪŌŪ.]+)\s+([a-zA-ZäöüÄÖÜß(,][^,]*.*)$/);
    if (commaChain && commaChain[1].trim().length >= 4 && commaChain[2].trim().length >= 2) {
      return [commaChain[1].trim(), commaChain[2].trim()];
    }

    // 5. Simple 2-token fallback ("amare lieben")
    const twoWords = line.match(/^([a-zA-ZāēīōūĀĒĪŌŪ]+)\s+([a-zA-ZäöüÄÖÜß().,/-]+)$/);
    if (twoWords) {
      return [twoWords[1].trim(), twoWords[2].trim()];
    }

    return ['', ''];
  }

  // Vocab parser (handles printed sheets, PDF text & bulk paste)
  function parseVocabText(rawText) {
    const cleaned = normalizeOCRText(rawText);
    const lines = cleaned
      .split('\n')
      .map((l) => l.trim().replace(/^[-–•*]\s+/, '').replace(/^\d+[.)]\s+/, ''))
      .filter((l) => l.length >= 3);

    const results = [];
    const seen = new Set();

    for (const line of lines) {
      // Skip obvious headers, page numbers, or garbage OCR lines
      if (/^(seite|lektion|unit|kapitel|vokabeln|wortschatz|latein|deutsch|lösung)\b/i.test(line) && !/[\t|;]/.test(line)) continue;
      if (/^[\d\s./\-–]+$/.test(line)) continue;
      const letterCount = (line.match(/[a-zA-ZäöüÄÖÜßāēīōūĀĒĪŌŪ]/g) || []).length;
      if (letterCount < 3) continue;

      const [rawLeft, rawRight] = splitLatinGermanSmart(line);
      const left = rawLeft.trim().replace(/^[,.;:]+|[,;:]+$/g, '').trim();
      const right = rawRight.trim().replace(/^[,.;:]+|[,;]+$/g, '').trim();
      if (!left || !right) continue;
      if (left.length < 2 || right.length < 2) continue;

      // Split optional extra info (Stammformen / Genitiv / Genus) after first comma
      let latin = left;
      let extra = '';
      const commaIdx = left.indexOf(',');
      if (commaIdx > 0) {
        latin = left.slice(0, commaIdx).trim();
        extra = left.slice(commaIdx + 1).trim();
      }

      if (!latin) continue;
      const key = `${latin.toLowerCase()}::${right.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      results.push({ latin, extra, german: right });
    }

    return results;
  }

  // Preprocess photo on offscreen canvas: resize, grayscale, boost contrast for sharper OCR
  async function preprocessImageForOCR(source) {
    const imgBitmap = source instanceof HTMLCanvasElement
      ? source
      : await createImageBitmap(source).catch(() => null);

    if (!imgBitmap) return source;

    const srcW = imgBitmap.width;
    const srcH = imgBitmap.height;
    // Scale to optimal OCR range (1500-2200px wide for small printed textbook text)
    let scale = 1;
    if (srcW < 1500) scale = Math.min(2.2, 1600 / Math.max(1, srcW));
    else if (srcW > 2400) scale = 2200 / srcW;

    const w = Math.round(srcW * scale);
    const h = Math.round(srcH * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(imgBitmap, 0, 0, w, h);

    // Grayscale + gentle contrast stretch (helps shadows & glossy book paper)
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    let min = 255;
    let max = 0;

    // Sample min/max luminance for adaptive stretch
    for (let i = 0; i < d.length; i += 16) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum < min) min = lum;
      if (lum > max) max = lum;
    }
    const range = Math.max(40, max - min);

    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      // Stretch contrast slightly and push background toward pure white
      let val = ((lum - min) / range) * 255;
      val = val > 188 ? 255 : Math.max(0, Math.min(255, (val - 128) * 1.32 + 128));
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas;
  }

  // Run Tesseract OCR with optimized settings for printed vocab tables
  async function runOCR(imageSource, statusPrefix = '') {
    await loadScript(TESSERACT_URL);
    const processed = await preprocessImageForOCR(imageSource);

    const worker = await window.Tesseract.createWorker('deu', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') {
          const pct = Math.max(15, Math.round((m.progress || 0) * 100));
          el.scanStatusText.textContent = `${statusPrefix}Erkenne Text… ${pct}%`;
          el.scanProgressFill.style.width = `${pct}%`;
        } else if (m.status) {
          el.scanStatusText.textContent = `${statusPrefix}Bereite Texterkennung vor…`;
        }
      },
    });

    try {
      await worker.setParameters({
        preserve_interword_spaces: '1',
        tessedit_pageseg_mode: '6', // Uniform block of text (preserves vocab rows!)
      });
      const result = await worker.recognize(processed);
      return result?.data?.text || '';
    } finally {
      await worker.terminate();
    }
  }

  // Import Sheet
  function switchImportTab(tab) {
    el.importTabs.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    el.tabScan.hidden = tab !== 'scan';
    el.tabPaste.hidden = tab !== 'paste';
    el.tabManual.hidden = tab !== 'manual';
  }

  function openImportSheet(initialTab = 'scan') {
    switchImportTab(initialTab);
    el.scanStatus.hidden = true;
    el.scanPreviewWrap.hidden = previewPairs.length === 0;
    el.importOverlay.hidden = false;
  }

  function renderPreviewList() {
    el.scanPreviewList.innerHTML = '';
    el.scanPreviewCount.textContent = `${previewPairs.length} ${previewPairs.length === 1 ? 'Vokabel' : 'Vokabeln'} bereit`;
    el.scanPreviewWrap.hidden = previewPairs.length === 0;

    previewPairs.forEach((pair, idx) => {
      const row = document.createElement('div');
      row.className = 'preview-row';
      row.innerHTML = `
        <input type="text" placeholder="Latein" value="${escapeHTML(pair.latin + (pair.extra ? ', ' + pair.extra : ''))}" />
        <input type="text" placeholder="Deutsch" value="${escapeHTML(pair.german)}" />
        <button type="button" class="mini-x" aria-label="Entfernen">×</button>
      `;
      const [laIn, deIn] = row.querySelectorAll('input');
      laIn.addEventListener('input', () => {
        const val = laIn.value.trim();
        const c = val.indexOf(',');
        if (c > 0) {
          pair.latin = val.slice(0, c).trim();
          pair.extra = val.slice(c + 1).trim();
        } else {
          pair.latin = val;
          pair.extra = '';
        }
      });
      deIn.addEventListener('input', () => {
        pair.german = deIn.value.trim();
      });
      row.querySelector('.mini-x').addEventListener('click', () => {
        previewPairs.splice(idx, 1);
        renderPreviewList();
      });
      el.scanPreviewList.appendChild(row);
    });
  }

  async function handleScanFile(file) {
    if (!file) return;
    el.scanStatus.hidden = false;
    el.scanProgressFill.style.width = '10%';

    try {
      let extractedText = '';

      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        el.scanStatusText.textContent = 'PDF-Reader wird geladen…';
        await loadScript(PDFJS_URL);
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;

        const buffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
        const pageTexts = [];

        for (let p = 1; p <= pdf.numPages; p++) {
          el.scanStatusText.textContent = `Lese PDF-Seite ${p} von ${pdf.numPages}…`;
          el.scanProgressFill.style.width = `${Math.round((p / pdf.numPages) * 85)}%`;
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();

          // Reconstruct lines using REAL horizontal gaps (column gap => \t, normal word gap => space)
          const rows = [];
          content.items.forEach((it) => {
            if (!it.str || !it.str.trim()) return;
            const x = it.transform[4];
            const y = it.transform[5];
            const w = it.width || 0;
            const h = Math.abs(it.height || it.transform[3] || 10);

            let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(4, h * 0.45));
            if (!row) {
              row = { y, h, items: [] };
              rows.push(row);
            }
            row.items.push({ x, endX: x + w, h, str: it.str.trim() });
          });

          rows.sort((a, b) => b.y - a.y);

          if (rows.length > 0) {
            rows.forEach((row) => {
              row.items.sort((a, b) => a.x - b.x);
              let line = '';
              let prevEnd = null;
              let avgFontH = row.h || 10;

              row.items.forEach((item) => {
                if (prevEnd !== null) {
                  const gap = item.x - prevEnd;
                  // Real column gap is clearly larger than a normal word space
                  if (gap > Math.max(14, avgFontH * 1.4)) {
                    line += '\t';
                  } else if (gap > 1.5) {
                    line += ' ';
                  }
                }
                line += item.str;
                prevEnd = Math.max(prevEnd || 0, item.endX);
              });
              if (line.trim()) pageTexts.push(line.trim());
            });
          } else {
            // Scanned image PDF (no embedded text) => render page to canvas & run OCR!
            const viewport = page.getViewport({ scale: 2.0 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            const ocrText = await runOCR(canvas, `Seite ${p}/${pdf.numPages}: `);
            if (ocrText.trim()) pageTexts.push(ocrText);
          }
        }
        extractedText = pageTexts.join('\n');
      } else {
        el.scanStatusText.textContent = 'Optimiere Bild für Texterkennung…';
        el.scanProgressFill.style.width = '12%';
        extractedText = await runOCR(file);
      }

      // Always put recognized raw text into the "Liste" tab so the user can inspect/fix if needed
      if (extractedText.trim()) {
        el.pasteInput.value = normalizeOCRText(extractedText).trim();
      }

      el.scanProgressFill.style.width = '100%';
      const pairs = parseVocabText(extractedText);

      if (pairs.length === 0) {
        el.scanStatusText.textContent = 'Keine Paare automatisch erkannt — prüfe den erkannten Text im Tab „Liste“ oder ergänze Zeilen unten.';
        previewPairs = [{ latin: '', extra: '', german: '' }];
      } else {
        el.scanStatusText.textContent = `Fertig! ${pairs.length} ${pairs.length === 1 ? 'Vokabel' : 'Vokabeln'} erkannt (bitte kurz prüfen).`;
        previewPairs = pairs;
      }
      renderPreviewList();
    } catch (err) {
      el.scanStatusText.textContent = err?.message || 'Scan fehlgeschlagen. Prüfe deine Internetverbindung oder füge Text über „Liste“ ein.';
      el.scanProgressFill.style.width = '0%';
    }
  }

  function confirmPreviewImport() {
    const set = getCurrentSet();
    if (!set) return;
    const valid = previewPairs.filter((p) => p.latin.trim() && p.german.trim());
    if (valid.length === 0) {
      showToast('Keine gültigen Vokabeln zum Übernehmen');
      return;
    }
    valid.forEach((p) => {
      set.words.push({
        id: uid(),
        latin: p.latin.trim(),
        extra: (p.extra || '').trim(),
        german: p.german.trim(),
        status: 'new',
      });
    });
    saveState();
    previewPairs = [];
    el.scanPreviewWrap.hidden = true;
    el.pasteInput.value = '';
    el.importOverlay.hidden = true;
    renderSetDetail();
    renderHome();
    showToast(`${valid.length} ${valid.length === 1 ? 'Vokabel' : 'Vokabeln'} hinzugefügt`);
  }

  // Edit single word
  function openEditWord(wordId) {
    const set = getCurrentSet();
    const word = set?.words?.find((w) => w.id === wordId);
    if (!word) return;
    editingWordId = wordId;
    resetDeleteBtn(el.deleteWordBtn);
    el.editLatinInput.value = word.latin;
    el.editExtraInput.value = word.extra || '';
    el.editGermanInput.value = word.german;
    el.editWordOverlay.hidden = false;
  }

  function handleSaveEditWord(e) {
    e.preventDefault();
    const set = getCurrentSet();
    const word = set?.words?.find((w) => w.id === editingWordId);
    if (!word) return;
    const latin = el.editLatinInput.value.trim();
    const german = el.editGermanInput.value.trim();
    if (!latin || !german) return;
    word.latin = latin;
    word.extra = el.editExtraInput.value.trim();
    word.german = german;
    saveState();
    el.editWordOverlay.hidden = true;
    renderSetDetail();
    showToast('Aktualisiert');
  }

  function handleDeleteWord() {
    if (!editingWordId) return;
    if (!el.deleteWordBtn.classList.contains('confirming')) {
      el.deleteWordBtn.classList.add('confirming');
      el.deleteWordBtn.textContent = 'Wirklich löschen?';
      deleteConfirmTimer = setTimeout(() => resetDeleteBtn(el.deleteWordBtn), 3000);
      return;
    }
    const set = getCurrentSet();
    if (!set) return;
    set.words = set.words.filter((w) => w.id !== editingWordId);
    saveState();
    el.editWordOverlay.hidden = true;
    renderSetDetail();
    renderHome();
    showToast('Gelöscht');
  }

  // Study engine
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startStudy(mode, hardOnly = false) {
    const set = getCurrentSet();
    if (!set || !set.words.length) return;
    studyMode = mode;
    let pool = set.words.slice();
    if (hardOnly) {
      pool = pool.filter((w) => w.status === 'again' || w.status === 'unsure');
    }
    if (pool.length === 0) return;

    studyQueue = shuffle(pool);
    studyTotal = studyQueue.length;
    studyDoneCount = 0;
    studyCorrectCount = 0;

    el.studyTitle.textContent = set.name;
    el.toggleDirBtn.textContent = studyDir === 'la-de' ? 'LA → DE' : 'DE → LA';
    el.studyDone.hidden = true;
    el.flashcardStage.hidden = mode !== 'flashcards';
    el.choiceStage.hidden = mode !== 'choice';
    el.quizStage.hidden = mode !== 'quiz';

    showView('study');
    renderStudyStep();
  }

  function buildChoices(targetWord) {
    const isLaToDe = studyDir === 'la-de';
    const answerText = (w) => (isLaToDe ? w.german : w.latin);
    const correctText = answerText(targetWord);

    const set = getCurrentSet();
    const sameSetPool = shuffle((set?.words || []).filter((w) => w.id !== targetWord.id && answerText(w) !== correctText));

    const otherPool = [];
    if (sameSetPool.length < 3) {
      state.sets.forEach((s) => {
        if (s.id === currentSetId) return;
        (s.words || []).forEach((w) => {
          if (w.id !== targetWord.id && answerText(w) !== correctText) {
            otherPool.push(w);
          }
        });
      });
    }

    const distractors = [];
    const usedTexts = new Set([correctText.toLowerCase()]);
    for (const candidate of [...sameSetPool, ...shuffle(otherPool)]) {
      const txt = answerText(candidate);
      if (usedTexts.has(txt.toLowerCase())) continue;
      usedTexts.add(txt.toLowerCase());
      distractors.push({ text: txt, isCorrect: false });
      if (distractors.length >= 3) break;
    }

    return shuffle([{ text: correctText, isCorrect: true }, ...distractors]);
  }

  function renderStudyStep() {
    if (studyQueue.length === 0) {
      el.flashcardStage.hidden = true;
      el.choiceStage.hidden = true;
      el.quizStage.hidden = true;
      el.studyDone.hidden = false;
      el.studyProgressFill.style.width = '100%';
      el.studyCounter.textContent = `${studyTotal} / ${studyTotal}`;
      el.studyDoneSummary.textContent = (studyMode === 'quiz' || studyMode === 'choice')
        ? `${studyCorrectCount} von ${studyTotal} richtig beantwortet.`
        : `Alle ${studyTotal} Vokabeln dieser Runde geschafft.`;
      renderSetDetail();
      renderHome();
      return;
    }

    const word = studyQueue[0];
    const progressPct = Math.round((studyDoneCount / Math.max(1, studyTotal)) * 100);
    el.studyProgressFill.style.width = `${progressPct}%`;
    el.studyCounter.textContent = `${Math.min(studyDoneCount + 1, studyTotal)} / ${studyTotal}`;

    const frontIsLatin = studyDir === 'la-de';
    const frontText = frontIsLatin ? word.latin : word.german;
    const frontExtra = frontIsLatin ? (word.extra || '') : '';
    const frontLabel = frontIsLatin ? 'Latein' : 'Deutsch';

    if (studyMode === 'flashcards') {
      cardRevealed = false;
      const backIsGerman = studyDir === 'la-de';

      // Reset flip instantly so the next card doesn't animate backwards showing its answer
      el.flashcardInner.classList.add('no-anim');
      el.flashcardInner.classList.remove('is-flipped');
      void el.flashcardInner.offsetWidth;
      el.flashcardInner.classList.remove('no-anim');

      el.cardFrontLabel.textContent = frontLabel;
      el.cardFrontWord.textContent = frontText;
      el.cardFrontExtra.textContent = frontExtra;

      el.cardBackLabel.textContent = backIsGerman ? 'Deutsch' : 'Latein';
      el.cardBackWord.textContent = backIsGerman ? word.german : word.latin;
      el.cardBackExtra.textContent = backIsGerman ? '' : (word.extra || '');

      el.ratingRow.hidden = true;
    } else if (studyMode === 'choice') {
      choiceAnswered = false;
      el.choiceSideLabel.textContent = frontLabel;
      el.choiceMainWord.textContent = frontText;
      el.choiceExtra.textContent = frontExtra;
      el.choiceNextBtn.hidden = true;
      el.choiceList.innerHTML = '';

      const options = buildChoices(word);
      options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'choice-btn';
        btn.textContent = opt.text;
        btn.addEventListener('click', () => handleChoiceSelect(btn, opt.isCorrect, word));
        el.choiceList.appendChild(btn);
      });
    } else {
      quizAnswered = false;
      el.quizSideLabel.textContent = frontLabel;
      el.quizMainWord.textContent = frontText;
      el.quizExtra.textContent = frontExtra;
      el.quizInput.value = '';
      el.quizInput.disabled = false;
      el.quizFeedback.hidden = true;
      el.quizSubmitBtn.textContent = 'Prüfen';
      setTimeout(() => el.quizInput.focus(), 60);
    }
  }

  function handleChoiceSelect(selectedBtn, isCorrect, word) {
    if (choiceAnswered) return;
    choiceAnswered = true;

    const buttons = Array.from(el.choiceList.querySelectorAll('.choice-btn'));
    const correctText = studyDir === 'la-de' ? word.german : word.latin;

    buttons.forEach((btn) => {
      btn.disabled = true;
      if (btn.textContent === correctText) {
        btn.classList.add('correct');
      }
    });

    if (isCorrect) {
      word.status = 'good';
      studyCorrectCount += 1;
    } else {
      selectedBtn.classList.add('wrong');
      word.status = 'again';
    }
    saveState();
    el.choiceNextBtn.hidden = false;
  }

  function revealFlashcard() {
    if (studyQueue.length === 0) return;
    cardRevealed = !cardRevealed;
    el.flashcardInner.classList.toggle('is-flipped', cardRevealed);
    if (cardRevealed) {
      el.ratingRow.hidden = false;
    }
  }

  function rateCurrentCard(rating) {
    if (studyQueue.length === 0) return;
    const word = studyQueue.shift();
    word.status = rating;
    saveState();

    if (rating === 'again') {
      // Bring it back shortly in the same session
      const insertAt = Math.min(2, studyQueue.length);
      studyQueue.splice(insertAt, 0, word);
    } else {
      studyDoneCount += 1;
      if (rating === 'good') studyCorrectCount += 1;
    }
    renderStudyStep();
  }

  function normalizeAnswer(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[.,;!?()]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function handleQuizSubmit(e) {
    e.preventDefault();
    if (studyQueue.length === 0) return;

    if (quizAnswered) {
      studyQueue.shift();
      studyDoneCount += 1;
      renderStudyStep();
      return;
    }

    const word = studyQueue[0];
    const userVal = normalizeAnswer(el.quizInput.value);
    if (!userVal) {
      el.quizInput.focus();
      return;
    }

    const targetRaw = studyDir === 'la-de' ? word.german : word.latin;
    const accepted = targetRaw.split(/[,;/]/).map(normalizeAnswer).filter(Boolean);
    const isCorrect = userVal === normalizeAnswer(targetRaw) || accepted.includes(userVal);

    quizAnswered = true;
    el.quizInput.disabled = true;
    el.quizFeedback.hidden = false;

    if (isCorrect) {
      word.status = 'good';
      studyCorrectCount += 1;
      el.quizFeedback.className = 'quiz-feedback ok';
      el.quizFeedback.textContent = `Richtig! ${targetRaw}`;
    } else {
      word.status = 'again';
      el.quizFeedback.className = 'quiz-feedback err';
      el.quizFeedback.textContent = `Richtig wäre: ${targetRaw}`;
    }
    saveState();
    el.quizSubmitBtn.textContent = 'Weiter';
  }

  // Backup
  function exportBackup() {
    const payload = JSON.stringify({
      app: 'latein-trainer',
      exportedAt: new Date().toISOString(),
      sets: state.sets,
      settings: state.settings,
    }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'latein-backup.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    el.menuOverlay.hidden = true;
    showToast('Backup gespeichert');
  }

  function importBackup(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed.sets)) throw new Error('Ungültig');
        state.sets = parsed.sets;
        if (parsed.settings) state.settings = { ...state.settings, ...parsed.settings };
        saveState();
        el.menuOverlay.hidden = true;
        renderHome();
        showToast(`${parsed.sets.length} Bereiche importiert`);
      } catch (_) {
        showToast('Datei konnte nicht gelesen werden');
      }
    };
    reader.readAsText(file);
  }

  // Bind overlay backdrop closes
  function bindOverlay(overlay, closeBtn) {
    closeBtn.addEventListener('click', () => { overlay.hidden = true; });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.hidden = true;
    });
  }

  // Event bindings
  el.addSetBtn.addEventListener('click', () => openSetEditor(null));
  bindOverlay(el.setEditorOverlay, el.closeSetEditorBtn);
  el.setForm.addEventListener('submit', handleSaveSet);
  el.deleteSetBtn.addEventListener('click', handleDeleteSet);

  el.backHomeBtn.addEventListener('click', () => {
    currentSetId = null;
    renderHome();
    showView('home');
  });
  el.editSetBtn.addEventListener('click', () => openSetEditor(currentSetId));
  el.openImportBtn.addEventListener('click', () => openImportSheet('scan'));
  el.emptyAddWordsBtn.addEventListener('click', () => openImportSheet('scan'));

  bindOverlay(el.importOverlay, el.closeImportBtn);
  el.importTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (btn) switchImportTab(btn.dataset.tab);
  });

  el.cameraScanBtn.addEventListener('click', () => el.cameraInput.click());
  el.fileScanBtn.addEventListener('click', () => el.fileScanInput.click());
  el.cameraInput.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) handleScanFile(f);
    e.target.value = '';
  });
  el.fileScanInput.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) handleScanFile(f);
    e.target.value = '';
  });

  el.addBlankPreviewBtn.addEventListener('click', () => {
    previewPairs.push({ latin: '', extra: '', german: '' });
    renderPreviewList();
  });
  el.confirmScanBtn.addEventListener('click', confirmPreviewImport);

  el.importPasteBtn.addEventListener('click', () => {
    const parsed = parseVocabText(el.pasteInput.value);
    if (parsed.length === 0) {
      showToast('Keine Vokabel-Paare gefunden');
      return;
    }
    previewPairs = parsed;
    switchImportTab('scan');
    el.scanStatus.hidden = false;
    el.scanStatusText.textContent = `${parsed.length} ${parsed.length === 1 ? 'Vokabel' : 'Vokabeln'} aus Text erkannt.`;
    el.scanProgressFill.style.width = '100%';
    renderPreviewList();
  });

  el.manualWordForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const set = getCurrentSet();
    if (!set) return;
    const latin = el.manualLatinInput.value.trim();
    const german = el.manualGermanInput.value.trim();
    if (!latin || !german) {
      showToast('Latein und Deutsch ausfüllen');
      return;
    }
    set.words.push({
      id: uid(),
      latin,
      extra: el.manualExtraInput.value.trim(),
      german,
      status: 'new',
    });
    saveState();
    el.manualLatinInput.value = '';
    el.manualExtraInput.value = '';
    el.manualGermanInput.value = '';
    el.manualLatinInput.focus();
    renderSetDetail();
    renderHome();
    showToast('Hinzugefügt');
  });

  bindOverlay(el.editWordOverlay, el.closeEditWordBtn);
  el.editWordForm.addEventListener('submit', handleSaveEditWord);
  el.deleteWordBtn.addEventListener('click', handleDeleteWord);

  el.startFlashcardsBtn.addEventListener('click', () => startStudy('flashcards', false));
  el.startChoiceBtn.addEventListener('click', () => startStudy('choice', false));
  el.startQuizBtn.addEventListener('click', () => startStudy('quiz', false));
  el.choiceNextBtn.addEventListener('click', () => {
    studyQueue.shift();
    studyDoneCount += 1;
    renderStudyStep();
  });
  el.studyHardOnlyBtn.addEventListener('click', () => startStudy('flashcards', true));

  el.exitStudyBtn.addEventListener('click', () => {
    renderSetDetail();
    showView('set');
  });
  el.studyBackToSetBtn.addEventListener('click', () => {
    renderSetDetail();
    showView('set');
  });
  el.studyRestartBtn.addEventListener('click', () => startStudy(studyMode, false));

  el.toggleDirBtn.addEventListener('click', () => {
    studyDir = studyDir === 'la-de' ? 'de-la' : 'la-de';
    el.toggleDirBtn.textContent = studyDir === 'la-de' ? 'LA → DE' : 'DE → LA';
    renderStudyStep();
  });

  el.flashcardBtn.addEventListener('click', revealFlashcard);
  el.ratingRow.addEventListener('click', (e) => {
    const btn = e.target.closest('.rate-btn');
    if (btn) rateCurrentCard(btn.dataset.rate);
  });
  el.quizForm.addEventListener('submit', handleQuizSubmit);

  el.menuBtn.addEventListener('click', () => { el.menuOverlay.hidden = false; });
  bindOverlay(el.menuOverlay, el.closeMenuBtn);

  el.themeSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.settings.theme = btn.dataset.theme;
    saveState();
    applyAppearance();
  });

  el.accentSelector.addEventListener('click', (e) => {
    const btn = e.target.closest('.swatch');
    if (!btn) return;
    state.settings.accent = btn.dataset.accent;
    saveState();
    applyAppearance();
  });

  el.exportBackupBtn.addEventListener('click', exportBackup);
  el.importBackupBtn.addEventListener('click', () => el.backupFileInput.click());
  el.backupFileInput.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) importBackup(f);
    e.target.value = '';
  });

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) {
      mq.addEventListener('change', () => {
        if (state.settings.theme === 'system') applyAppearance();
      });
    }
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  renderHome();
})();
