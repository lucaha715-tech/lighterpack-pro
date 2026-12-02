/**
 * 裝備選取區畫面。
 * 篩選用 PackingActions.filterGear，加入清單用 PackingActions.addGearToList。
 * 這個檔案只負責把結果畫出來。
 */
window.GearPicker = (function () {
  function renderFilter() {
    const select = document.getElementById('filterPropertySelect');
    if (!select) return;
    const current = select.value || 'all';
    const esc = PackingRules.escapeHtml;
    let html = '<option value="all">顯示全部裝備</option>';
    html += '<option value="unclassified" style="color: #9c9c9c; font-style: italic;">❌ 顯示未分類裝備</option>';
    html += PackingState.data.properties.map(function (name) {
      return '<option value="' + esc(name) + '">' + esc(name) + '</option>';
    }).join('');
    select.innerHTML = html;
    const stillValid = current === 'all' || current === 'unclassified' || PackingState.data.properties.includes(current);
    select.value = stillValid ? current : 'all';
  }

  function renderPool() {
    const container = document.getElementById('gearPoolContainer');
    const filterSelect = document.getElementById('filterPropertySelect');
    if (!container) return;

    const filterValue = filterSelect ? filterSelect.value : 'all';
    const filtered = PackingActions.filterGear(GearWarehouse.list(), filterValue);
    container.innerHTML = '';
    if (filtered.length === 0) {
      container.innerHTML = '<p style="color: #6d4c41; font-size: 14px;">無符合此性質的裝備</p>';
      renderPhone();
      return;
    }

    const esc = PackingRules.escapeHtml;
    const validTargets = [];
    TripList.currentList().forEach(function (main) {
      main.subCategories.forEach(function (sub) { validTargets.push(main.id + '|' + sub.id); });
    });

    filtered.forEach(function (gear) {
      const chosen = gear.lastSelectedTarget && validTargets.includes(gear.lastSelectedTarget)
        ? gear.lastSelectedTarget
        : (validTargets[0] || '');

      let options = '';
      TripList.currentList().forEach(function (main, mainIndex) {
        const optionStyle = 'style="background-color: ' + TripList.tint(TripList.color(mainIndex), 0.25) + '; color: #3e2723; font-weight: 500;"';
        main.subCategories.forEach(function (sub) {
          const value = main.id + '|' + sub.id;
          const selected = chosen === value ? ' selected' : '';
          options += '<option value="' + esc(value) + '"' + selected + ' ' + optionStyle + '>' + esc(main.name) + ' ➔ ' + esc(sub.name) + '</option>';
        });
      });

      const tags = gear.props && gear.props.length
        ? gear.props.map(function (name) {
          return '<span class="tag" style="font-size:10px; padding:0px 4px;" title="' + esc(name) + '">' + esc(name) + '</span>';
        }).join('')
        : '<span style="font-size:10px; color:#9c9c9c; font-style:italic; padding-left:4px;">未分類</span>';

      const item = document.createElement('div');
      item.className = 'gear-pool-item';
      item.innerHTML =
        '<div style="display:flex; align-items:center; width:100%; gap:4px; min-width:0;">' +
          '<span class="pool-gear-icon" data-gear-id="' + esc(gear.id) + '" style="font-size:14px; flex-shrink:0; user-select:none; display:inline-flex; align-items:center; width:16px; justify-content:center;">' + GearWarehouse.icon(gear.name) + '</span>' +
          '<input type="text" class="compact-input-name" value="' + esc(gear.name) + '" data-gear-id="' + esc(gear.id) + '" onchange="GearWarehouse.rename(this.dataset.gearId, this.value)">' +
          '<div style="display:inline-flex; align-items:center; flex-shrink:0; height:18px; margin-right:2px;">' +
            '<input type="number" step="any" class="compact-input-weight" value="' + gear.weight + '" data-gear-id="' + esc(gear.id) + '" onchange="GearWarehouse.setWeight(this.dataset.gearId, this.value)">' +
            '<span style="font-size:12px; color:#797d7f; font-weight:500; margin-left:1px;">g</span>' +
          '</div>' +
          '<select class="compact-select-target" data-gear-id="' + esc(gear.id) + '" onchange="GearWarehouse.rememberTarget(this.dataset.gearId, this.value)">' +
            (options || '<option value="">未建小項</option>') +
          '</select>' +
          '<button type="button" class="compact-action-btn" style="background-color:var(--primary); color:#fff;" data-gear-id="' + esc(gear.id) + '" onclick="GearPicker.pull(this.dataset.gearId)" title="加入清單">＋</button>' +
        '</div>' +
        '<div style="display:flex; align-items:center; justify-content:space-between; width:100%; box-sizing:border-box;">' +
          '<div style="display:flex; align-items:center; gap:5px; min-width:0;">' +
            '<button type="button" class="compact-action-btn btn-secondary" style="height:18px; width:22px; font-size:11px; background-color:#a19482;" data-gear-id="' + esc(gear.id) + '" onclick="GearPicker.openProps(this.dataset.gearId)" title="編輯裝備性質標籤">🏷️</button>' +
            '<div style="display:flex; align-items:center; gap:2px; overflow:hidden; white-space:nowrap;">' + tags + '</div>' +
          '</div>' +
          '<button type="button" class="compact-action-btn btn-danger" style="height:18px; width:24px; font-size:11px;" data-gear-id="' + esc(gear.id) + '" onclick="GearWarehouse.remove(this.dataset.gearId)" title="從倉庫永久刪除此裝備">🗑️</button>' +
        '</div>';
      container.appendChild(item);
    });
    renderPhone();
  }

  function currentFilter() {
    const select = document.getElementById('filterPropertySelect');
    return select && select.value ? select.value : 'all';
  }

  function setFilter(value) {
    const select = document.getElementById('filterPropertySelect');
    if (select) select.value = value;
    renderPool();
  }

  function setQuery(value) {
    nameQuery = String(value || '');
    const field = document.getElementById('phoneGearQuery');
    if (field && field.value !== nameQuery) field.value = nameQuery;
    renderPhone();
  }

  function targetChoices() {
    const list = [];
    TripList.currentList().forEach(function (main, mainIndex) {
      const color = TripList.color(mainIndex);
      main.subCategories.forEach(function (sub) {
        list.push({
          value: main.id + '|' + sub.id,
          label: main.name + ' → ' + sub.name,
          subName: sub.name,
          color: color,
          tint: TripList.tint(color, 0.25)
        });
      });
    });
    return list;
  }

  function currentPlacement(gearId) {
    let found = '';
    TripList.currentList().forEach(function (main) {
      main.subCategories.forEach(function (sub) {
        if (found) return;
        if (sub.items.some(function (item) { return item.repoId === gearId; })) {
          found = main.id + '|' + sub.id;
        }
      });
    });
    return found;
  }

  let pendingGearId = '';
  let nameQuery = '';

  function toast(text) {
    const el = document.getElementById('packToast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('is-on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { el.classList.remove('is-on'); }, 1600);
  }

  function renderPhone() {
    const chips = document.getElementById('phoneChips');
    const list = document.getElementById('phoneGearList');
    if (!chips || !list) return;
    const filterValue = currentFilter();
    const esc = PackingRules.escapeHtml;
    const options = [{ value: 'all', label: '全部' }, { value: 'unclassified', label: '未分類' }];
    PackingState.data.properties.forEach(function (name) { options.push({ value: name, label: name }); });
    chips.innerHTML = options.map(function (option) {
      const active = option.value === filterValue ? ' is-active' : '';
      return '<button type="button" class="phone-chip' + active + '" data-filter="' + esc(option.value) + '" onclick="GearPicker.setFilter(this.dataset.filter)">' + esc(option.label) + '</button>';
    }).join('');

    const onList = {};
    TripList.currentList().forEach(function (main) {
      main.subCategories.forEach(function (sub) {
        sub.items.forEach(function (item) { onList[item.repoId] = true; });
      });
    });
    const needle = nameQuery.trim().toLowerCase();
    const filtered = PackingActions.filterGear(GearWarehouse.list(), filterValue).filter(function (gear) {
      if (!needle) return true;
      return String(gear.name).toLowerCase().indexOf(needle) !== -1;
    });
    if (filtered.length === 0) {
      list.innerHTML = '<p style="color:#6d4c41;">無符合的裝備</p>';
      return;
    }
    list.innerHTML = filtered.map(function (gear) {
      const mark = onList[gear.id] ? '<span class="phone-on-list">（已加入）</span>' : '';
      return '<button type="button" class="phone-gear-row" data-gear-id="' + esc(gear.id) + '" onclick="GearPicker.quickAdd(this.dataset.gearId)">' +
        '<span class="phone-gear-name">' + GearWarehouse.icon(gear.name) + ' ' + esc(gear.name) + mark + '</span>' +
        '<span class="phone-gear-weight">' + WeightChart.format(gear.weight, 1) + 'g</span>' +
        '<span class="phone-gear-add">加入</span></button>';
    }).join('');
  }

  function commitAdd(gearId, target) {
    const parts = String(target).split('|');
    const choice = targetChoices().find(function (item) { return item.value === target; });
    const result = TripList.addGear(parts[0], parts[1], gearId);
    if (result && result.ok) toast('已加入' + (choice ? choice.subName : '清單'));
  }

  function quickAdd(gearId) {
    const gear = GearWarehouse.find(gearId);
    if (!gear) return;
    const choices = targetChoices();
    if (choices.length === 0) return alert('請先建立小項分類');
    const placed = currentPlacement(gearId);
    if (placed) return commitAdd(gearId, placed);
    pendingGearId = gearId;
    document.body.classList.add('is-picking');
    const box = document.getElementById('phoneTargetBox');
    const esc = PackingRules.escapeHtml;
    box.classList.add('is-open');
    box.innerHTML = '<div class="phone-target-head"><span>加入到哪個分類？</span>' +
      '<button type="button" class="btn-sm btn-secondary" onclick="GearPicker.cancelTarget()">取消</button></div>' +
      '<div class="phone-target-list">' +
      choices.map(function (item) {
        return '<button type="button" class="phone-target-choice" data-target="' + esc(item.value) + '" onclick="GearPicker.chooseTarget(this.dataset.target)" style="background-color:' + item.tint + '; border-left:8px solid ' + item.color + ';">' +
          '<span class="color-indicator" style="background-color:' + item.color + ';"></span>' +
          esc(item.label) + '</button>';
      }).join('') +
      '</div>';
  }

  function cancelTarget() {
    pendingGearId = '';
    document.body.classList.remove('is-picking');
    const box = document.getElementById('phoneTargetBox');
    if (!box) return;
    box.classList.remove('is-open');
    box.innerHTML = '';
  }

  function chooseTarget(value) {
    const gearId = pendingGearId;
    document.body.classList.remove('is-picking');
    const box = document.getElementById('phoneTargetBox');
    box.classList.remove('is-open');
    box.innerHTML = '';
    commitAdd(gearId, value);
  }

  function pull(gearId) {
    const select = document.querySelector('.compact-select-target[data-gear-id="' + CSS.escape(gearId) + '"]');
    if (!select || !select.value) return alert('請先建立小項分類');
    const parts = select.value.split('|');
    TripList.addGear(parts[0], parts[1], gearId);
  }

  function openProps(gearId) {
    const gear = GearWarehouse.find(gearId);
    if (!gear) return;
    const esc = PackingRules.escapeHtml;
    document.getElementById('modalGearId').value = gearId;
    document.getElementById('modalGearName').textContent = '修改：' + gear.name;
    document.getElementById('modalCheckboxes').innerHTML = PackingState.data.properties.map(function (name) {
      const checked = gear.props && gear.props.includes(name) ? ' checked' : '';
      return '<label style="font-size:14px; user-select:none;"><input type="checkbox" value="' + esc(name) + '" class="modal-prop-cb"' + checked + '> ' + esc(name) + '</label>';
    }).join('');
    document.getElementById('editPropModal').style.display = 'flex';
  }

  function closeModal() {
    document.getElementById('editPropModal').style.display = 'none';
  }

  function saveProps() {
    const gearId = document.getElementById('modalGearId').value;
    const props = Array.from(document.querySelectorAll('.modal-prop-cb:checked')).map(function (box) { return box.value; });
    closeModal();
    GearWarehouse.setProps(gearId, props);
  }

  const modal = document.getElementById('editPropModal');
  if (modal) {
    modal.addEventListener('click', function (event) {
      if (event.target === modal) closeModal();
    });
  }

  return {
    renderFilter: renderFilter,
    renderPool: renderPool,
    setFilter: setFilter,
    setQuery: setQuery,
    quickAdd: quickAdd,
    chooseTarget: chooseTarget,
    cancelTarget: cancelTarget,
    pull: pull,
    openProps: openProps,
    closeModal: closeModal,
    saveProps: saveProps
  };
})();
