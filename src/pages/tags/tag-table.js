async function render() {
  const res = await localArea.get(['blockedLogs', 'bannedChannels', 'blockedCategories']);
  updateClearButton();
  const allLogs = Array.isArray(res?.blockedLogs) ? res.blockedLogs : [];
  const bannedChannels = Array.isArray(res?.bannedChannels) ? res.bannedChannels : [];
  const bannedSet = new Set(bannedChannels.map(normChannel).filter(Boolean));
  const categoryRule = isCategoryView ? res?.blockedCategories?.[categoryKey] : null;
  categoryCount = Math.max(Number(categoryRule?.count) || 0, 0);
  if (isCategoryView) {
    categoryTotalEl.textContent = t('tag.categoryTotal', { count: categoryCount });
  }

  const filteredLogs = isCategoryView
    ? allLogs.filter((entry) => entry?.source === 'category' && normTag(entry?.tag) === categoryKey)
    : tagKey
      ? allLogs.filter((entry) => entry?.source !== 'category' && normTag(entry?.tag) === tagKey)
      : allLogs;

  allRows = normalizeEntries(filteredLogs, bannedSet);
  renderRows();
}

// «Вручну» — це бани, які користувач заблокував сам, а не через рішення тегу.
// Для них у журналі тег дорівнює MANUAL_REASON (або такого тегу немає взагалі).
function matchesType(r) {
  if (typeMode === 'all') return true;
  if (typeMode === 'manual') return r.action === 'ban' && i18n.isManualReason(r.tag);
  return r.action === typeMode;
}

function renderRows() {
  const query = normChannel(searchQuery);
  const banCount = allRows.filter((r) => r.action === 'ban').length;
  const ignoreCount = allRows.filter((r) => r.action === 'ignore').length;
  const rows = allRows.filter(
    (r) =>
      matchesType(r) &&
      (!query || normChannel(r.channel).includes(query))
  );
  const filtering = query !== '' || typeMode !== 'all';

  metaEl.textContent = t('tag.meta', {
    total: allRows.length,
    bans: banCount,
    ignores: ignoreCount
  });
  if (filtering) {
    metaEl.textContent += ' · ' + t('tag.metaFiltered', { found: rows.length, total: allRows.length });
  }
  rowsEl.replaceChildren();

  if (!rows.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'empty';
    td.textContent = query
      ? t('tag.noSearchResults', { query: searchQuery.trim() })
      : filtering
        ? t('tag.noTypeResults')
        : t('tag.empty');
    tr.appendChild(td);
    rowsEl.appendChild(tr);
  } else {
    rows.forEach((entry, i) => {
      const tr = document.createElement('tr');

      const tdIdx = document.createElement('td');
      tdIdx.textContent = String(i + 1);

      const tdCh = document.createElement('td');
      tdCh.textContent = entry.channel;
      if (entry.action === 'ignore' && entry.hits > 1) {
        const hits = document.createElement('span');
        hits.style.color = '#adadb8';
        hits.textContent = ` (×${entry.hits})`;
        tdCh.appendChild(hits);
      }

      const tdBadge = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = entry.action === 'ban' ? 'badge-ban' : 'badge-ignore';
      badge.textContent = entry.action === 'ban' ? t('tag.badgeBan') : t('tag.badgeIgnore');
      tdBadge.appendChild(badge);

      const tdTag = document.createElement('td');
      const reason = entry.tag || (entry.action === 'ban' ? MANUAL_REASON : tagKey);
      if (i18n.isManualReason(reason)) {
        const manualBadge = document.createElement('span');
        manualBadge.className = 'badge-manual';
        manualBadge.textContent = t('tag.manualReason');
        tdTag.appendChild(manualBadge);
      } else {
        tdTag.textContent = reason || '—';
      }

      const tdDate = document.createElement('td');
      tdDate.textContent = formatDate(entry.blockedAt);

      const tdActions = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.className = 'row-actions';

      const select = document.createElement('select');
      select.className = 'mode-select';
      select.disabled = isCategoryView;
      const optIgnore = document.createElement('option');
      optIgnore.value = 'ignore';
      optIgnore.textContent = t('tag.optionIgnore');
      const optBan = document.createElement('option');
      optBan.value = 'ban';
      optBan.textContent = t('tag.optionBan');
      select.append(optIgnore, optBan);
      select.value = entry.action;
      select.addEventListener('change', () => setChannelAction(entry.channel, entry.tag, select.value));

      const unbanBtn = document.createElement('button');
      unbanBtn.className = 'unban';
      unbanBtn.textContent = t('tag.unbanBtn');
      unbanBtn.addEventListener('click', () => unblockChannel(entry.channel));

      wrap.append(select, unbanBtn);
      tdActions.appendChild(wrap);

      tr.append(tdIdx, tdCh, tdBadge, tdTag, tdDate, tdActions);
      rowsEl.appendChild(tr);
    });
  }
}

function updateClearButton() {
  clearIgnoreBtn.textContent = clearLabel(Boolean(tagKey));
  // На сторінці тегу ручні бани не належать тегу, тому кнопка там неактивна.
  clearIgnoreBtn.disabled = Boolean(tagKey) && typeMode === 'manual';
}

