function renderCategories() {
  if (!categoryList) return;
  categoryList.replaceChildren();
  const entries = Object.entries(categoryMap).sort((a, b) =>
    (a[1]?.label || a[0]).localeCompare(b[1]?.label || b[0], currentLang)
  );

  for (const [key, rule] of entries) {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.className = 'tag-link';
    label.textContent = rule.label || key;

    const select = document.createElement('select');
    select.className = 'mode-select';
    select.title = t('options.categoryModeTitle');
    const optIgnore = document.createElement('option');
    optIgnore.value = 'ignore';
    optIgnore.textContent = t('options.modeIgnore');
    const optBan = document.createElement('option');
    optBan.value = 'ban';
    optBan.textContent = t('options.modeBan');
    select.append(optIgnore, optBan);
    select.value = normMode(rule.mode);
    select.addEventListener('change', async () => {
      const nextMode = normMode(select.value);
      if (!await updateCategoryRules('setCategoryRule', {
        key,
        label: rule.label,
        mode: nextMode,
        onlyExisting: true
      })) {
        select.value = normMode(rule.mode);
      }
    });

    const remove = document.createElement('button');
    remove.className = 'btn-remove';
    remove.textContent = '−';
    remove.title = t('options.removeCategoryTitle');
    remove.addEventListener('click', () => updateCategoryRules('removeCategoryRule', { key }));

    li.append(label, select, remove);
    categoryList.appendChild(li);
  }
}

