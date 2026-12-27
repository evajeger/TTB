function render() {
  const tagEntries = Object.entries(tagMap).map(([key, rule]) => ({
    key,
    rule,
    type: 'tag'
  }));
  const categoryEntries = Object.entries(categoryMap).map(([key, rule]) => ({
    key,
    rule,
    type: 'category'
  }));
  const entries = [...tagEntries, ...categoryEntries].sort((a, b) =>
    (Number(b.rule.count) || 0) - (Number(a.rule.count) || 0) ||
    (a.rule.label || a.key).localeCompare(b.rule.label || b.key, currentLang) ||
    a.type.localeCompare(b.type)
  );

  let totalBanned = 0;
  let totalIgnored = 0;
  for (const { rule } of entries) {
    const count = Number(rule?.count) || 0;
    if (normMode(rule?.mode) === 'ban') totalBanned += count;
    else totalIgnored += count;
  }
  if (summaryEl) {
    summaryEl.textContent = t('options.summary', {
      total: entries.length,
      banned: totalBanned,
      ignored: totalIgnored
    });
  }

  ruleList.replaceChildren();
  for (const { key, rule, type } of entries) {
    const label = rule.label || key;
    const li = document.createElement('li');
    let ruleName;

    if (type === 'tag') {
      ruleName = document.createElement('a');
      ruleName.className = 'tag-link';
      ruleName.href = `../tags/tag.html?tag=${encodeURIComponent(key)}`;
      const name = document.createElement('span');
      name.textContent = label;
      const count = document.createElement('span');
      count.className = 'count-pill';
      count.textContent = String(Number(rule.count) || 0);
      ruleName.append(name, count);
    } else {
      ruleName = document.createElement('a');
      ruleName.className = 'tag-link';
      ruleName.href = `../tags/tag.html?category=${encodeURIComponent(key)}`;
      const name = document.createElement('span');
      name.textContent = label;
      const count = document.createElement('span');
      count.className = 'count-pill';
      count.textContent = String(Number(rule.count) || 0);
      ruleName.append(name, count);
    }

    const typeSelect = document.createElement('select');
    typeSelect.className = 'mode-select';
    typeSelect.title = t('options.ruleTypeTitle');
    const tagOption = document.createElement('option');
    tagOption.value = 'tag';
    tagOption.textContent = t('options.ruleTypeTag');
    const categoryOption = document.createElement('option');
    categoryOption.value = 'category';
    categoryOption.textContent = t('options.ruleTypeCategory');
    tagOption.disabled = type !== 'tag' && Boolean(tagMap[key]);
    categoryOption.disabled = type !== 'category' && Boolean(categoryMap[key]);
    typeSelect.append(tagOption, categoryOption);
    typeSelect.value = type;
    typeSelect.addEventListener('change', async () => {
      if (!await moveRuleType(key, type, typeSelect.value)) {
        typeSelect.value = type;
      }
    });

    const modeSelect = document.createElement('select');
    modeSelect.className = 'mode-select';
    modeSelect.title = t('options.modeTitle');
    const ignoreOption = document.createElement('option');
    ignoreOption.value = 'ignore';
    ignoreOption.textContent = t('options.modeIgnore');
    const banOption = document.createElement('option');
    banOption.value = 'ban';
    banOption.textContent = t('options.modeBan');
    modeSelect.append(ignoreOption, banOption);
    modeSelect.value = normMode(rule.mode);
    modeSelect.addEventListener('change', () => {
      if (type === 'tag') {
        updateTagStats('setTagMode', {
          key,
          label,
          mode: normMode(modeSelect.value),
          onlyExisting: true
        });
      } else {
        updateCategoryRules('setCategoryRule', {
          key,
          label,
          mode: normMode(modeSelect.value),
          onlyExisting: true
        });
      }
    });

    const parts = [ruleName, typeSelect, modeSelect];
    const mutedRules = type === 'tag' ? notifySettings.mutedTags : notifySettings.mutedCategories;
    const muted = mutedRules.includes(key);
    const bellButton = document.createElement('button');
    bellButton.className = muted ? 'btn-bell muted' : 'btn-bell';
    bellButton.replaceChildren(buildBellIcon());
    bellButton.title = t(muted ? 'options.notifyRuleOff' : 'options.notifyRuleTitle');
    bellButton.setAttribute('aria-label', bellButton.title);
    bellButton.setAttribute('aria-pressed', String(!muted));
    bellButton.addEventListener('click', () => {
      const next = new Set(mutedRules);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveNotify(type === 'tag'
        ? { mutedTags: [...next] }
        : { mutedCategories: [...next] });
    });

    const partialRules = type === 'tag' ? partialTags : partialCategories;
    const partialOn = partialRules.includes(key);
    const partialButton = document.createElement('button');
    partialButton.className = partialOn ? 'btn-partial on' : 'btn-partial';
    partialButton.textContent = '~';
    partialButton.title = t(partialOn ? 'options.partialOn' : 'options.partialOff');
    partialButton.setAttribute('aria-pressed', String(partialOn));
    partialButton.addEventListener('click', () => {
      const next = new Set(partialRules);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      if (type === 'tag') savePartial([...next]);
      else savePartialCategories([...next]);
    });
    parts.push(bellButton, partialButton);

    if (partialOn && key.length < 4) {
      const shortMessage = t('options.partialShort');
      const warning = document.createElement('span');
      warning.className = 'partial-warn';
      warning.textContent = '⚠';
      warning.title = shortMessage;
      warning.setAttribute('role', 'button');
      warning.setAttribute('tabindex', '0');
      warning.setAttribute('aria-label', shortMessage);
      warning.style.cursor = 'pointer';

      const warningMessage = document.createElement('span');
      warningMessage.className = 'partial-warn-text';
      warningMessage.textContent = shortMessage;
      warningMessage.style.display = 'none';
      const toggleMessage = () => {
        warningMessage.style.display = warningMessage.style.display === 'none' ? '' : 'none';
      };
      warning.addEventListener('click', toggleMessage);
      warning.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          toggleMessage();
        }
      });
      parts.splice(1, 0, warning, warningMessage);
      li.classList.add('has-warn');
    }

    const removeButton = document.createElement('button');
    removeButton.className = 'btn-remove';
    removeButton.textContent = '−';
    removeButton.title = t('options.removeTitle');
    removeButton.addEventListener('click', async () => {
      if (type === 'tag') {
        await updateTagStats('removeTag', { key });
        if (notifySettings.mutedTags.includes(key)) {
          await saveNotify({ mutedTags: notifySettings.mutedTags.filter((item) => item !== key) });
        }
        if (partialTags.includes(key)) {
          await savePartial(partialTags.filter((item) => item !== key));
        }
      } else {
        await updateCategoryRules('removeCategoryRule', { key });
      }
    });
    parts.push(removeButton);
    li.append(...parts);
    ruleList.appendChild(li);
  }
}
