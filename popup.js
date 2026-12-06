const listEl = document.getElementById('ext-list');
const emptyEl = document.getElementById('empty');
const searchEl = document.getElementById('search');
const openExtensionsBtn = document.getElementById('open-extensions');
const reloadDevBtn = document.getElementById('reload-dev');

let allExtensions = [];
const selfId = chrome.runtime && chrome.runtime.id;

function getIconUrl(ext) {
  if (!ext.icons || ext.icons.length === 0) return null;
  const sorted = [...ext.icons].sort((a, b) => a.size - b.size);
  const pick = sorted.find((i) => i.size >= 16) || sorted[sorted.length - 1];
  return pick ? pick.url : null;
}

function makeFallbackIcon(name) {
  const span = document.createElement('span');
  span.className = 'ext-icon fallback';
  span.textContent = (name || '?').trim().charAt(0).toUpperCase() || '?';
  span.setAttribute('aria-hidden', 'true');
  return span;
}

function makeIcon(ext) {
  const url = getIconUrl(ext);
  if (!url) return makeFallbackIcon(ext.name);
  const img = document.createElement('img');
  img.className = 'ext-icon';
  img.alt = '';
  img.width = 16;
  img.height = 16;
  img.src = url;
  img.addEventListener('error', () => {
    img.replaceWith(makeFallbackIcon(ext.name));
  }, { once: true });
  return img;
}

function metaText(ext) {
  const parts = [];
  const type = (ext.type || 'extension').toLowerCase();
  if (type !== 'extension') parts.push(type.replace('_', ' '));
  if (ext.installType === 'development') parts.push('unpacked');
  if (ext.mayDisable === false) parts.push('locked');
  return parts.join(' · ');
}

function makeReloadButton(ext) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'reload-btn';
  btn.dataset.reloadId = ext.id;
  btn.title = `Reload ${ext.name || 'extension'}`;
  btn.setAttribute('aria-label', `Reload ${ext.name || 'extension'}`);
  btn.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 2.5a5.5 5.5 0 1 0 4.38 2.16.5.5 0 0 1 .8-.6A6.5 6.5 0 1 1 8 1.5c1.54 0 2.95.54 4.06 1.44V1.5a.5.5 0 0 1 1 0v2.8a.5.5 0 0 1-.5.5H9.8a.5.5 0 0 1 0-1h1.56A5.48 5.48 0 0 0 8 2.5z"/></svg>';
  return btn;
}

function render(extensions) {
  listEl.replaceChildren();
  const query = searchEl.value.trim().toLowerCase();
  const filtered = extensions.filter((ext) => {
    if (!query) return true;
    const hay = `${ext.name || ''} ${ext.description || ''}`.toLowerCase();
    return hay.includes(query);
  });

  const devCount = extensions.filter((e) => e.installType === 'development').length;
  reloadDevBtn.title = devCount ? `Reload unpacked extensions (${devCount})` : 'No unpacked extensions to reload';
  reloadDevBtn.disabled = devCount === 0;

  if (filtered.length === 0) {
    emptyEl.hidden = false;
    emptyEl.textContent = query ? 'No matches.' : 'No extensions found.';
    return;
  }
  emptyEl.hidden = true;

  for (const ext of filtered) {
    const row = document.createElement('li');
    row.className = 'ext-row';
    row.dataset.id = ext.id;
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-pressed', String(!!ext.enabled));
    row.title = ext.description || ext.name || '';
    if (!ext.enabled) row.classList.add('disabled');
    if (ext.mayDisable === false) {
      row.classList.add('locked');
      row.title = (ext.name || 'This extension') + ' can\'t be turned off by your browser.';
      row.setAttribute('aria-disabled', 'true');
    }

    const icon = makeIcon(ext);

    const info = document.createElement('div');
    info.className = 'ext-info';

    const name = document.createElement('div');
    name.className = 'ext-name';
    name.textContent = ext.name || 'Unknown extension';

    const metaStr = metaText(ext);
    info.append(name);
    if (metaStr) {
      const meta = document.createElement('div');
      meta.className = 'ext-meta';
      meta.textContent = metaStr;
      info.append(meta);
    }

    const actions = document.createElement('div');
    actions.className = 'row-actions';

    const dot = document.createElement('span');
    dot.className = 'state-dot';
    dot.setAttribute('aria-hidden', 'true');
    actions.append(dot);

    if (ext.installType === 'development') {
      actions.prepend(makeReloadButton(ext));
    }

    row.append(icon, info, actions);
    listEl.append(row);
  }
}

function sortExtensions(list) {
  return [...list].sort((a, b) =>
    (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
  );
}

async function loadExtensions() {
  const items = await chrome.management.getAll();
  allExtensions = sortExtensions(
    items.filter((ext) =>
      ext.id !== selfId &&
      (ext.type === 'extension' || ext.type === 'theme' || ext.type === 'hosted_app' || ext.type === 'packaged_app' || ext.type === 'legacy_packaged_app')
    )
  );
  if (allExtensions.length === 0) {
    allExtensions = sortExtensions(items.filter((ext) => ext.id !== selfId));
  }
  render(allExtensions);
}

async function toggleExtension(id) {
  const ext = allExtensions.find((e) => e.id === id);
  if (!ext || ext.mayDisable === false) return;
  const next = !ext.enabled;
  try {
    await chrome.management.setEnabled(id, next);
    ext.enabled = next;
    render(allExtensions);
  } catch (err) {
    console.error('Failed to toggle extension', id, err);
    await loadExtensions();
  }
}

async function reloadExtension(id) {
  const ext = allExtensions.find((e) => e.id === id);
  if (!ext) return;
  const wasEnabled = !!ext.enabled;
  try {
    // Reload by toggling off/on so unpacked code is picked up again.
    await chrome.management.setEnabled(id, !wasEnabled);
    await chrome.management.setEnabled(id, wasEnabled);
    ext.enabled = wasEnabled;
  } catch (err) {
    console.error('Failed to reload extension', id, err);
  } finally {
    await loadExtensions();
  }
}

async function reloadDevExtensions() {
  const devExts = allExtensions.filter((e) => e.installType === 'development');
  if (devExts.length === 0) return;
  reloadDevBtn.disabled = true;
  reloadDevBtn.title = 'Reloading...';
  try {
    for (const ext of devExts) {
      const wasEnabled = !!ext.enabled;
      try {
        await chrome.management.setEnabled(ext.id, !wasEnabled);
        await chrome.management.setEnabled(ext.id, wasEnabled);
      } catch (err) {
        console.error('Failed to reload extension', ext.id, err);
      }
    }
  } finally {
    await loadExtensions();
  }
}

function rowIdFromEvent(e) {
  const row = e.target.closest('.ext-row');
  return row ? row.dataset.id : null;
}

listEl.addEventListener('click', (e) => {
  const reloadBtn = e.target.closest('[data-reload-id]');
  if (reloadBtn) {
    e.preventDefault();
    e.stopPropagation();
    reloadExtension(reloadBtn.dataset.reloadId);
    return;
  }
  const id = rowIdFromEvent(e);
  if (id) toggleExtension(id);
});

listEl.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const reloadBtn = e.target.closest('[data-reload-id]');
  if (reloadBtn) {
    e.preventDefault();
    e.stopPropagation();
    reloadExtension(reloadBtn.dataset.reloadId);
    return;
  }
  const id = rowIdFromEvent(e);
  if (!id) return;
  e.preventDefault();
  toggleExtension(id);
});

searchEl.addEventListener('input', () => {
  render(allExtensions);
});

openExtensionsBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: 'chrome://extensions' });
});

reloadDevBtn.addEventListener('click', () => {
  reloadDevExtensions();
});

// Keep the list in sync when extensions change outside this popup.
if (chrome.management) {
  const refreshIfKnown = (info, enabled) => {
    const ext = allExtensions.find((e) => e.id === info.id);
    if (ext) {
      ext.enabled = enabled;
      render(allExtensions);
    } else {
      loadExtensions();
    }
  };
  chrome.management.onEnabled && chrome.management.onEnabled.addListener((info) => refreshIfKnown(info, true));
  chrome.management.onDisabled && chrome.management.onDisabled.addListener((info) => refreshIfKnown(info, false));
  chrome.management.onInstalled && chrome.management.onInstalled.addListener(() => loadExtensions());
  chrome.management.onUninstalled && chrome.management.onUninstalled.addListener(() => loadExtensions());
}

loadExtensions().catch((err) => {
  console.error('Failed to load extensions', err);
  emptyEl.hidden = false;
  emptyEl.textContent = 'Could not load extensions.';
});
