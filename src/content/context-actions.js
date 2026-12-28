function showToast(message, isError = false) {
  const existing = document.getElementById('ttb-toast');
  if (existing) existing.remove();
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  const toast = document.createElement('div');
  toast.id = 'ttb-toast';
  toast.textContent = message;
  toast.style.cssText = [
    'position: fixed',
    'bottom: 20px',
    'right: 20px',
    'z-index: 2147483647',
    `background: ${isError ? '#4d1f24' : '#1f1f23'}`,
    `color: ${isError ? '#ffb3b3' : '#efeff1'}`,
    `border: 1px solid ${isError ? '#e03131' : '#9147ff'}`,
    'border-radius: 8px',
    'padding: 10px 14px',
    'font-family: system-ui, sans-serif',
    'font-size: 13px',
    'font-weight: 500',
    'box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45)',
    'pointer-events: none'
  ].join(';');

  (document.body || document.documentElement).appendChild(toast);
  toastTimer = setTimeout(() => {
    toast.remove();
    toastTimer = null;
  }, 2600);
}

async function applyTagRuleFromContext(rawTag, mode) {
  const cleanMode = normalizeMode(mode);
  const label = String(rawTag?.label || rawTag || '').trim().replace(/\s+/g, ' ');
  const key = normalizeTagKey(rawTag?.key || label);

  if (!key) {
    showToast(t('toast.tagNotFound'), true);
    return;
  }

  const res = await txCall('setTagMode', { key, label, mode: cleanMode });
  if (!res.ok) {
    showToast(t('toast.tagSaveFailed'), true);
    return;
  }
  const stats = res.result;

  tagMap = stats;
  filterStreams();

  const actionLabel = cleanMode === 'ban' ? t('toast.tagActionBan') : t('toast.tagActionIgnore');
  showToast(t('toast.tagSaved', { label: stats[key].label, action: actionLabel }));
}

async function applyChannelBanFromContext(rawChannel) {
  const display = String(rawChannel || '').trim();
  const key = normalizeChannel(display);

  if (!key) {
    showToast(t('toast.channelNotFound'), true);
    return false;
  }

  const res = await txCall('banChannel', { display });
  if (!res.ok) {
    showToast(t('toast.channelSaveFailed'), true);
    return false;
  }
  const alreadyBanned = res.result?.alreadyBanned === true;
  bannedChannels.add(key);
  seenSessionBlocks.add(`ban::${key}`);
  filterStreams();

  showToast(
    alreadyBanned
      ? t('toast.channelAlreadyBanned', { channel: display })
      : t('toast.channelBanned', { channel: display })
  );
  return true;
}

function getCardContainer(card) {
  return (
    card.closest('.tw-tower > div') ||
    card.closest('[data-target="directory-container"] > div') ||
    card
  );
}

// Режим налагодження: ставимо true, щоб бачити в консолі, на якому кроці зупинився авто-клік.
const TTB_DEBUG = false;
function debugLog(...args) {
  if (TTB_DEBUG) console.debug('[TwitchTagBlocker]', ...args);
}

// Кнопка «⋮» не залежить від мови: це кнопка з aria-expanded у блоці feedback-card.
