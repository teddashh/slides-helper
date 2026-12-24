// Both authoring entry points use the same SSE framing and terminal events.
export async function* generationEvents(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '', bytes = 0, consumed = false;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) { consumed = true; return; }
      bytes += value.byteLength;
      if (bytes > 24 * 1024 * 1024) throw new Error('Generation response too large');
      // A CRLF (or UTF-8 character) may straddle transport chunks.
      const start = Math.max(0, pending.length - 3);
      pending += decoder.decode(value, {stream:true});
      const separator = /\r?\n\r?\n/g;
      separator.lastIndex = start;
      let match, offset = 0;
      while ((match = separator.exec(pending))) {
        const lines = pending.slice(offset, match.index).split(/\r?\n/);
        offset = separator.lastIndex;
        const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        const raw = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        if (!raw) continue;
        const data = JSON.parse(raw);
        const terminal = event === 'complete' || event === 'error';
        if (terminal) {
          // Let a normal HTTP response finish. Cancelling at the last data byte
          // makes Chromium report a failed request, even after a valid result.
          let timer;
          try {
            consumed = await Promise.race([
              reader.read().then(chunk => chunk.done),
              new Promise(resolve => { timer = setTimeout(() => resolve(false), 250); })
            ]);
          } finally { clearTimeout(timer); }
        }
        yield {event,data};
        if (terminal) return;
      }
      if (offset) pending = pending.slice(offset);
    }
  } finally {
    if (!consumed) reader.cancel().catch(() => { /* A fetch abort also closes its body. */ });
    reader.releaseLock();
  }
}

/** Free-model generation UI. API credentials stay in this dialog's memory. */
export function setupGeneration({ onWorkflow, translate, getDeck, getTheme, onComplete, beforeRevise, notify, available, staticMode }) {
  const t = translate;
  const make = (tag, key, className = '') => { const node = document.createElement(tag); if (key) { node.textContent = t(key); node.dataset.i18n = key; } node.className = className; return node; };
  const dialog = make('dialog'); dialog.id = 'generation-dialog';
  const heading = make('h2', 'aiCreate'); heading.id = 'generation-title';
  const disclosure = make('p', 'aiDisclosure');
  const keyLabel = make('label'); keyLabel.append(make('span', 'aiKey'));
  const keyInput = make('input'); keyInput.type = 'password'; keyInput.id = 'generation-key'; keyInput.autocomplete = 'off'; keyInput.spellcheck = false; keyInput.maxLength = 512; keyLabel.append(keyInput);
  const promptLabel = make('label'); promptLabel.append(make('span', 'aiPrompt'));
  const prompt = make('textarea'); prompt.id = 'generation-prompt'; prompt.rows = 6; prompt.maxLength = 6000; promptLabel.append(prompt);
  const quota = make('p', null, 'small'); quota.id = 'generation-quota';
  const status = make('p'); status.id = 'generation-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const actions = make('div', null, 'dialog-actions');
  const cancel = make('button', 'cancel'); cancel.type = 'button'; cancel.id = 'generation-cancel';
  const submit = make('button', 'aiGenerate', 'primary'); submit.type = 'button'; submit.id = 'generation-submit'; actions.append(cancel, submit);
  dialog.append(heading, disclosure, keyLabel, promptLabel, quota, status, actions); document.body.append(dialog);
  let revise = false, controller = null, busy = false;
  const quotaText = value => `${t('aiQuota')} ${value.remaining} / ${value.limit}`;
  const open = async editing => {
    const current=editing?getDeck():null;
    if(current?.workflow||current?.slides.some(slide=>slide.image||slide.regions||slide.design||slide.icons||slide.sections)){
      try{return onWorkflow();}catch(error){return notify(error.message);}
    }
    if (!available()) return notify(t('serverNeeded'));
    revise = editing; heading.textContent = t(editing ? 'aiRevise' : 'aiCreate'); status.textContent = ''; prompt.value = '';
    dialog.showModal(); prompt.focus();
    try { const response = await fetch('./api/generation/status', { signal: AbortSignal.timeout(5000) }); if (response.ok) quota.textContent = quotaText(await response.json()); } catch { quota.textContent = t('networkError'); }
  };
  const create = make('button', 'aiCreate', 'quiet'); create.id = 'ai-create'; create.addEventListener('click', () => open(false));
  const edit = make('button', 'aiRevise'); edit.id = 'ai-revise'; edit.addEventListener('click', () => open(true));
  document.querySelector('.intro-actions').append(create); document.querySelector('.editor-actions').append(edit);
  if (staticMode) { create.disabled = true; edit.disabled = true; create.title = t('serverNeeded'); edit.title = t('serverNeeded'); }
  const close = () => { controller?.abort(); dialog.close(); };
  cancel.addEventListener('click', close); dialog.addEventListener('cancel', () => controller?.abort()); dialog.addEventListener('close', () => controller?.abort());
  submit.addEventListener('click', async () => {
    if (busy) return;
    if (!keyInput.value.trim() || !prompt.value.trim()) { status.textContent = t('aiRequired'); return; }
    busy = true; submit.disabled = true; keyInput.disabled = true; prompt.disabled = true; status.textContent = t('aiWorking');
    controller = new AbortController(); const timeout = window.setTimeout(() => controller.abort(), 65000);
    const original = revise ? structuredClone(getDeck()) : null;
    const payload = { prompt: prompt.value.trim(), apiKey: keyInput.value.trim(), theme: getTheme(), ...(original ? { deck: original } : {}) };
    let completed = false;
    try {
      const response = await fetch('./api/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal });
      if (!response.ok) { const error = await response.json(); throw new Error(error.error || t('networkError')); }
      if (!response.body) throw new Error(t('networkError'));
      for await (const {event,data} of generationEvents(response.body)) {
        controller.signal.throwIfAborted();
        if (event === 'status') status.textContent = String(data.message || t('aiWorking'));
        if (event === 'error') throw new Error(data.error || t('networkError'));
        if (event === 'complete') {
          if (original) beforeRevise();
          onComplete(data.deck);
          if (data.quota) quota.textContent = quotaText(data.quota);
          completed = true;
          status.textContent = t('aiReady');
          dialog.close();
          notify(t('aiReady'));
        }
      }
      if (!completed) throw new Error(t('aiIncomplete'));
    } catch (error) { if (!completed) status.textContent = error.name === 'AbortError' ? t('aiCancelled') : error.message; }
    finally { clearTimeout(timeout); controller = null; busy = false; submit.disabled = false; keyInput.disabled = false; prompt.disabled = false; }
  });
}
