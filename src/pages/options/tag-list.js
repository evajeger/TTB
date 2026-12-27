function render() {
  const entries = Object.entries(tagMap).sort(
    (a, b) => (Number(b[1]?.count) || 0) - (Number(a[1]?.count) || 0)
  );
  let totalBanned = 0;
  let totalIgnored = 0;
  for (const [, v] of entries) {
    const count = Number(v?.count) || 0;
    if (normMode(v?.mode) === 'ban') {
      totalBanned += count;
    } else {
      totalIgnored += count;
    }
  }

  if (summaryEl) {
    summaryEl.textContent = t('options.summary', {
      total: entries.length,
      banned: totalBanned,
      ignored: totalIgnored
    });
  }
  tagList.replaceChildren();

  entries.forEach(([key, info], idx) => {
    const count = Number(info?.count) || 0;
    const label = info?.label || key;
    const mode = normMode(info?.mode);

    const li = document.createElement('li');

    const link = document.createElement('a');
    link.className = 'tag-link';
    link.href = `../tags/tag.html?tag=${encodeURIComponent(key)}`;

    const titleSpan = document.createElement('span');
    titleSpan.textContent = `${idx + 1}. ${label}`;

    const pillSpan = document.createElement('span');
    pillSpan.className = 'count-pill';
    pillSpan.textContent = String(count);

    link.append(titleSpan, pillSpan);

    const select = document.createElement('select');
    select.className = 'mode-select';
    select.title = t('options.modeTitle');
    const optIgnore = document.createElement('option');
    optIgnore.value = 'ignore';
    optIgnore.textContent = t('options.modeIgnore');
    const optBan = document.createElement('option');
    optBan.value = 'ban';
    optBan.textContent = t('options.modeBan');
    select.append(optIgnore, optBan);
    select.value = mode;
    select.addEventListener('change', async () => {
      const nextMode = normMode(select.value);
      await updateTagStats('setTagMode', { key, label, mode: nextMode, onlyExisting: true });
    });

    const btn = document.createElement('button');
    btn.className = 'btn-remove';
    btn.textContent = '−';
    btn.title = t('options.removeTitle');
    btn.addEventListener('click', async () => {
      await updateTagStats('removeTag', { key });
      if (notifySettings.mutedTags.includes(key)) {
        await saveNotify({ mutedTags: notifySettings.mutedTags.filter((k) => k !== key) });
      }
      if (partialTags.includes(key)) {
        await savePartial(partialTags.filter((k) => k !== key));
      }
    });

    const muted = notifySettings.mutedTags.includes(key);
    const bellBtn = document.createElement('button');
    bellBtn.className = muted ? 'btn-bell muted' : 'btn-bell';
    bellBtn.replaceChildren(buildBellIcon());
    bellBtn.title = t(muted ? 'options.notifyTagOff' : 'options.notifyTagTitle');
    bellBtn.setAttribute('aria-label', bellBtn.title);
    bellBtn.setAttribute('aria-pressed', String(!muted));
    bellBtn.addEventListener('click', () => {
      const next = new Set(notifySettings.mutedTags);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveNotify({ mutedTags: [...next] });
    });

    const partialOn = partialTags.includes(key);
    const partialBtn = document.createElement('button');
    partialBtn.className = partialOn ? 'btn-partial on' : 'btn-partial';
    partialBtn.textContent = '~';
    partialBtn.title = t(partialOn ? 'options.partialOn' : 'options.partialOff');
    partialBtn.setAttribute('aria-pressed', String(partialOn));
    partialBtn.addEventListener('click', () => {
      const next = new Set(partialTags);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      savePartial([...next]);
    });

    const parts = [link, select, bellBtn, partialBtn, btn];
    if (partialOn && key.length < 4) {
      // Значок: підказка при наведенні, а клік показує текст (зручно на телефоні).
      const shortMsg = t('options.partialShort');
      const warn = document.createElement('span');
      warn.className = 'partial-warn';
      warn.textContent = '⚠';
      warn.title = shortMsg;
      warn.setAttribute('role', 'button');
      warn.setAttribute('tabindex', '0');
      warn.setAttribute('aria-label', shortMsg);
      warn.style.cursor = 'pointer';
      const msgEl = document.createElement('span');
      msgEl.className = 'partial-warn-text';
      msgEl.textContent = shortMsg;
      msgEl.style.display = 'none';
      const toggleMsg = () => {
        msgEl.style.display = msgEl.style.display === 'none' ? '' : 'none';
      };
      warn.addEventListener('click', toggleMsg);
      warn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleMsg();
        }
      });
      // Ставимо значок одразу після тегу, поруч із кількістю заблокованих.
      parts.splice(1, 0, warn, msgEl);
      li.classList.add('has-warn');
    }
    li.append(...parts);
    tagList.appendChild(li);
  });
  renderCategories();
}

