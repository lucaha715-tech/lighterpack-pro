/**
 * 主程式：旅行清單架構
 * 管行程、大項、小項，以及清單上的數量、備註、收折、團體均分。
 * 裝備的名稱、重量、性質留在倉庫，清單只記倉庫編號。
 */
window.PackingState = (function () {
  const STORAGE_KEY = 'lighterpack_pro_state';

  function createDefault() {
    return {
      currentTripId: 't1',
      properties: ['保暖', '睡眠', '防曬', '醫療', '排汗', '炊具', '雨具'],
      collapsedSubs: {},
      checkedItems: {},
      gearRepository: [
        { id: 'g1', name: '輕量單人帳', weight: 850, props: ['睡眠'], lastSelectedTarget: 'm1|s1' },
        { id: 'g2', name: '羽絨睡袋 -10C', weight: 1100, props: ['睡眠'], lastSelectedTarget: 'm1|s2' },
        { id: 'g3', name: '鈦合金攻頂爐', weight: 45, props: ['炊具'], lastSelectedTarget: '' }
      ],
      trips: {
        t1: {
          title: '我的當前打包清單',
          packingList: [
            {
              id: 'm1',
              name: '睡眠系統',
              isGroupGear: false,
              groupPeopleCount: 1,
              subCategories: [
                { id: 's1', name: '帳篷類', items: [{ repoId: 'g1', count: 1, note: '' }] },
                { id: 's2', name: '睡墊睡袋類', items: [{ repoId: 'g2', count: 1, note: '' }] }
              ]
            }
          ]
        }
      }
    };
  }

  const state = {
    data: createDefault(),
    load: function () {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        this.data = createDefault();
        return;
      }
      try {
        this.data = PackingRules.sanitize(JSON.parse(saved));
      } catch (error) {
        console.error('LocalStorage 讀取失敗', error);
        this.data = createDefault();
      }
    },
    save: function () {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    },
    update: function (mutator) {
      mutator(this.data);
      this.data = PackingRules.sanitize(this.data);
      this.save();
    },
    replace: function (next) {
      this.data = PackingRules.sanitize(next);
      this.save();
    },
    newId: function (prefix) {
      return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    }
  };

  return state;
})();

window.TripList = (function () {
  const catColors = ['#388e3c', '#1976d2', '#f57c00', '#d81b60', '#7b1fa2', '#fbc02d', '#0097a7', '#e53935'];

  function color(index) {
    return catColors[index % catColors.length];
  }

  function tint(hex, alpha) {
    const raw = String(hex).replace('#', '');
    const red = parseInt(raw.substring(0, 2), 16);
    const green = parseInt(raw.substring(2, 4), 16);
    const blue = parseInt(raw.substring(4, 6), 16);
    return 'rgba(' + red + ', ' + green + ', ' + blue + ', ' + alpha + ')';
  }

  function currentTrip() {
    return PackingState.data.trips[PackingState.data.currentTripId];
  }

  function currentList() {
    return currentTrip().packingList;
  }

  function findMain(data, mainId) {
    const trip = data.trips[data.currentTripId];
    return trip.packingList.find(function (main) { return main.id === mainId; });
  }

  function findSub(data, mainId, subId) {
    const main = findMain(data, mainId);
    return main && main.subCategories.find(function (sub) { return sub.id === subId; });
  }

  function renderSelect() {
    const select = document.getElementById('tripSelect');
    if (!select) return;
    const esc = PackingRules.escapeHtml;
    select.innerHTML = Object.keys(PackingState.data.trips).map(function (id) {
      const selected = id === PackingState.data.currentTripId ? ' selected' : '';
      return '<option value="' + esc(id) + '"' + selected + '>' + esc(PackingState.data.trips[id].title) + '</option>';
    }).join('');
  }

  function renderHeader() {
    const titleLabel = document.getElementById('tripTitleLabel');
    if (!titleLabel) return;
    let text = titleLabel.querySelector('.trip-title-text');
    if (!text) {
      titleLabel.textContent = '';
      text = document.createElement('span');
      text.className = 'trip-title-text';
      titleLabel.appendChild(text);
    }
    text.textContent = currentTrip().title || '未命名清單';
  }

  function renderList() {
    const container = document.getElementById('packingListContainer');
    if (!container) return;
    const list = currentList();
    if (list.length === 0) {
      container.innerHTML = '<p style="color: #5d4037; font-weight: 500;">目前清單空空如也，請先在左側建立大項種類與小項。</p>';
      return;
    }

    const esc = PackingRules.escapeHtml;
    container.innerHTML = '';

    list.forEach(function (main, index) {
      const raw = WeightChart.rawMain(main);
      const shared = WeightChart.personalMain(main);
      const assigned = color(index);
      const mainDiv = document.createElement('div');
      mainDiv.className = 'main-category';

      const peopleField = main.isGroupGear
        ? '分攤人數: <input type="number" min="2" value="' + main.groupPeopleCount + '" data-main="' + esc(main.id) + '" style="width:38px; margin:0; padding:2px; font-size:11px;" onchange="TripList.setGroupPeople(this.dataset.main, this.value)">人'
        : '';
      mainDiv.innerHTML =
        '<div class="main-head" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; border-bottom:1px solid rgba(0,0,0,0.08); padding-bottom:8px;">' +
          '<div class="main-head-name" style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">' +
            '<span class="color-indicator" style="background-color: ' + assigned + ';"></span>' +
            '<h3 class="main-title" data-main="' + esc(main.id) + '">📁 <span class="main-title-text">' + esc(main.name) + '</span></h3>' +
            '<span class="weight-badge" data-weight-main="' + esc(main.id) + '">' + WeightChart.format(raw, 1) + 'g</span>' +
            (main.isGroupGear
              ? '<span class="group-badge" data-group-main="' + esc(main.id) + '">👤 人均: ' + WeightChart.format(shared, 1) + 'g (' + main.groupPeopleCount + '人分攤)</span>'
              : '') +
            '<button type="button" class="btn-sm btn-secondary" data-main="' + esc(main.id) + '" onclick="TripList.renameMain(this.dataset.main)">✏️</button>' +
            '<button type="button" class="btn-sm btn-danger" data-main="' + esc(main.id) + '" onclick="TripList.deleteMain(this.dataset.main)">🗑️</button>' +
          '</div>' +
          '<div class="flex-box main-share" style="background:rgba(255,255,255,0.4); padding:4px 8px; border-radius:6px; font-size:12px;">' +
            '<label style="cursor:pointer; font-weight:bold;"><input type="checkbox" data-main="' + esc(main.id) + '" ' + (main.isGroupGear ? 'checked' : '') + ' onchange="TripList.toggleGroup(this.dataset.main, this.checked)"> 👥 團體裝備均分</label>' +
            peopleField +
          '</div>' +
        '</div>' +
        '<div class="flex-box main-add-sub" style="margin-top:10px;">' +
          '<input type="text" id="newSubCatName_' + esc(main.id) + '" placeholder="新增子項名稱" style="margin:0; padding:4px; font-size:12px;">' +
          '<button type="button" class="btn-sm" data-main="' + esc(main.id) + '" onclick="TripList.addSub(this.dataset.main)">新增小項</button>' +
        '</div>';

      main.subCategories.forEach(function (sub) {
        const collapsed = !!PackingState.data.collapsedSubs[sub.id];
        const subDiv = document.createElement('div');
        subDiv.className = 'sub-category';
        subDiv.innerHTML =
          '<div class="sub-head">' +
            '<div class="sub-head-main" style="display:flex; align-items:center; gap:6px;">' +
              '<button type="button" class="fold-btn" data-sub="' + esc(sub.id) + '" onclick="TripList.toggleSub(this.dataset.sub)">' + (collapsed ? '[＋ 展開]' : '[－ 收折]') + '</button>' +
              '<h4 class="sub-title" data-main="' + esc(main.id) + '" data-sub="' + esc(sub.id) + '">📂 <span class="sub-title-text">' + esc(sub.name) + '</span></h4>' +
              '<span class="weight-badge" data-weight-sub="' + esc(sub.id) + '" style="background-color:#8c6239;">' + WeightChart.format(WeightChart.rawSub(sub), 1) + 'g</span>' +
            '</div>' +
            '<div class="sub-head-actions">' +
              '<button type="button" class="btn-sm btn-secondary" style="padding:2px 6px; font-size:11px;" data-main="' + esc(main.id) + '" data-sub="' + esc(sub.id) + '" onclick="TripList.renameSub(this.dataset.main, this.dataset.sub)">✏️</button>' +
              '<button type="button" class="btn-sm btn-danger" style="padding:2px 6px; font-size:11px;" data-main="' + esc(main.id) + '" data-sub="' + esc(sub.id) + '" onclick="TripList.deleteSub(this.dataset.main, this.dataset.sub)">🗑️</button>' +
            '</div>' +
          '</div>';

        if (!collapsed) {
          sub.items.forEach(function (item, itemIndex) {
            const gear = GearWarehouse.find(item.repoId);
            if (!gear) return;
            const row = document.createElement('div');
            const phone = window.Layout && Layout.isPhone();
            row.className = 'gear-item-row' + (phone ? ' phone-list-row' : '');
            const nameHtml = '<span class="left-list-gear-name" data-repo-label="' + esc(gear.id) + '">' + GearWarehouse.icon(gear.name) + ' ' + esc(gear.name) + '</span>';
            const weightHtml = '<span class="left-list-gear-weight" data-unit-weight="' + esc(gear.id) + '">' + WeightChart.format(gear.weight, 2) + ' g</span>';
            const removeHtml = '<button type="button" class="btn-sm btn-danger" data-main="' + esc(main.id) + '" data-sub="' + esc(sub.id) + '" data-index="' + itemIndex + '" onclick="TripList.removeFromList(this.dataset.main, this.dataset.sub, this.dataset.index)">移除</button>';
            if (phone) {
              row.innerHTML =
                '<div class="phone-item-name">' + nameHtml + '</div>' +
                '<div class="phone-item-controls">' +
                  weightHtml +
                  '<div class="qty-stepper">' +
                    '<button type="button" class="qty-btn" data-main="' + esc(main.id) + '" data-sub="' + esc(sub.id) + '" data-index="' + itemIndex + '" onclick="TripList.stepCount(this.dataset.main, this.dataset.sub, this.dataset.index, -1)">−</button>' +
                    '<span class="qty-value">' + item.count + '</span>' +
                    '<button type="button" class="qty-btn" data-main="' + esc(main.id) + '" data-sub="' + esc(sub.id) + '" data-index="' + itemIndex + '" onclick="TripList.stepCount(this.dataset.main, this.dataset.sub, this.dataset.index, 1)">＋</button>' +
                  '</div>' +
                  removeHtml +
                '</div>';
            } else {
              row.innerHTML =
                '<div class="gear-item-main">' +
                  '<div class="left-list-gear-meta">' + nameHtml + weightHtml + '</div>' +
                  '<input type="text" class="note-input" value="' + esc(item.note || '') + '" placeholder="✍️ 獨立備註" data-main="' + esc(main.id) + '" data-sub="' + esc(sub.id) + '" data-index="' + itemIndex + '" onchange="TripList.updateNote(this.dataset.main, this.dataset.sub, this.dataset.index, this.value)">' +
                '</div>' +
                '<div class="flex-box qty-box">' +
                  '<span>數量:</span>' +
                  '<input type="number" value="' + item.count + '" min="1" style="width:45px; margin:0; padding:2px;" data-main="' + esc(main.id) + '" data-sub="' + esc(sub.id) + '" data-index="' + itemIndex + '" onchange="TripList.updateCount(this.dataset.main, this.dataset.sub, this.dataset.index, this.value)">' +
                  removeHtml +
                '</div>';
            }
            subDiv.appendChild(row);
          });
          if (sub.items.length === 0) {
            subDiv.insertAdjacentHTML('beforeend', '<p style="color:#6d4c41; font-size:12px; margin-left:10px;">尚無裝備，請從右側選擇加入</p>');
          }
        } else {
          subDiv.insertAdjacentHTML('beforeend', '<p class="sub-collapsed-note" style="color:#797d7f; font-size:12px; font-style:italic;">已收合 ' + sub.items.length + ' 項裝備</p>');
        }
        mainDiv.appendChild(subDiv);
      });

      container.appendChild(mainDiv);
    });
  }

  function switchTrip() {
    const select = document.getElementById('tripSelect');
    if (!select || !PackingState.data.trips[select.value]) return;
    const nextId = select.value;
    PackingState.update(function (data) { data.currentTripId = nextId; });
    ChecklistIO.exitToEditor();
    renderAll();
  }

  function openNewTripModal() {
    const input = document.getElementById('modalNewTripName');
    if (input) input.value = '';
    const select = document.getElementById('modalCopyStructureSelect');
    if (select) {
      const esc = PackingRules.escapeHtml;
      select.innerHTML = '<option value="none">建立全新空白清單 (不複製任何資料)</option>' +
        Object.keys(PackingState.data.trips).map(function (id) {
          return '<option value="' + esc(id) + '">複製自「' + esc(PackingState.data.trips[id].title) + '」</option>';
        }).join('');
    }
    if (select) select.onchange = noteTripSource;
    noteTripSource();
    document.getElementById('newTripModal').style.display = 'flex';
  }

  function noteTripSource() {
    const source = document.getElementById('modalCopyStructureSelect');
    const blank = !source || source.value === 'none';
    const copyBox = document.getElementById('modalCopyModeBox');
    const starterBox = document.getElementById('modalStarterBox');
    if (copyBox) copyBox.style.display = blank ? 'none' : 'block';
    if (starterBox) starterBox.style.display = blank ? 'block' : 'none';
  }

  function closeNewTripModal() {
    document.getElementById('newTripModal').style.display = 'none';
  }

  function submitNewTrip() {
    const nameCheck = PackingRules.requireText(document.getElementById('modalNewTripName').value, '行程清單名稱');
    if (!nameCheck.ok) return alert('請輸入行程清單名稱！');

    const sourceId = document.getElementById('modalCopyStructureSelect').value;
    if (sourceId === 'none') {
      const result = PackingActions.createStarterTrip(PackingState.data, {
        title: nameCheck.value,
        region: document.getElementById('modalTripRegion').value,
        kind: document.getElementById('modalTripKind').value
      }, PackingState.newId);
      if (!result.ok) return alert(result.message);
      PackingState.replace(result.state);
      closeNewTripModal();
      ChecklistIO.exitToEditor();
      renderAll();
      return;
    }

    const mode = document.getElementById('modalCopyModeSelect').value;
    const newId = PackingState.newId('t_');
    let copied = [];

    if (sourceId !== 'none' && PackingState.data.trips[sourceId]) {
      copied = PackingState.data.trips[sourceId].packingList.map(function (main) {
        return {
          id: PackingState.newId('m_'),
          name: main.name,
          isGroupGear: !!main.isGroupGear,
          groupPeopleCount: main.groupPeopleCount || 1,
          subCategories: main.subCategories.map(function (sub) {
            return {
              id: PackingState.newId('s_'),
              name: sub.name,
              items: mode === 'all' ? sub.items.map(function (item) { return { repoId: item.repoId, count: item.count, note: item.note || '' }; }) : []
            };
          })
        };
      });
    }

    PackingState.update(function (data) {
      data.trips[newId] = { title: nameCheck.value, packingList: copied };
      data.currentTripId = newId;
    });
    closeNewTripModal();
    ChecklistIO.exitToEditor();
    renderAll();
  }

  function deleteCurrentTrip() {
    const gate = PackingRules.canDeleteTrip(PackingState.data);
    if (!gate.ok) return alert(gate.message);
    const title = currentTrip().title;
    if (!confirm('確定要刪除「' + title + '」嗎？沒有被其他行程使用的範本裝備會一併從倉庫移除。')) return;
    PackingState.update(function (data) {
      delete data.trips[data.currentTripId];
      PackingActions.dropUnusedStarterGear(data);
    });
    renderAll();
  }

  function beginInlineEdit(host, textEl, current, label, onSave) {
    if (!host || !textEl || host.querySelector('input')) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'main-rename-input';
    input.value = current;
    input.setAttribute('aria-label', label);
    textEl.replaceWith(input);
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn-sm';
    ok.textContent = '確定';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn-sm btn-secondary';
    cancel.textContent = '取消';
    host.appendChild(ok);
    host.appendChild(cancel);
    input.focus();
    input.select();
    let done = false;
    function finish(saveIt) {
      if (done) return;
      if (!saveIt) {
        done = true;
        renderAll();
        return;
      }
      const nameCheck = PackingRules.requireText(input.value, label);
      if (!nameCheck.ok) {
        alert(nameCheck.message);
        input.focus();
        return;
      }
      done = true;
      onSave(nameCheck.value);
      renderAll();
    }
    ok.addEventListener('click', function () { finish(true); });
    cancel.addEventListener('click', function () { finish(false); });
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') finish(true);
      if (event.key === 'Escape') finish(false);
    });
  }

  function renameTripTitle() {
    const host = document.getElementById('tripTitleLabel');
    const text = host && host.querySelector('.trip-title-text');
    beginInlineEdit(host, text, currentTrip().title, '行程清單名稱', function (value) {
      PackingState.update(function (data) { data.trips[data.currentTripId].title = value; });
    });
  }

  function addMain() {
    const input = document.getElementById('newMainCatName');
    const nameCheck = PackingRules.requireText(input ? input.value : '', '大項名稱');
    if (!nameCheck.ok) return alert(nameCheck.message);
    PackingState.update(function (data) {
      data.trips[data.currentTripId].packingList.push({
        id: PackingState.newId('m_'),
        name: nameCheck.value,
        isGroupGear: false,
        groupPeopleCount: 1,
        subCategories: []
      });
    });
    if (input) input.value = '';
    renderAll();
  }

  function renameMain(mainId) {
    const main = findMain(PackingState.data, mainId);
    if (!main) return;
    const title = document.querySelector('.main-title[data-main="' + CSS.escape(mainId) + '"]');
    const text = title && title.querySelector('.main-title-text');
    beginInlineEdit(title, text, main.name, '大項名稱', function (value) {
      PackingState.update(function (data) {
        const target = findMain(data, mainId);
        if (target) target.name = value;
      });
    });
  }

  function deleteMain(mainId) {
    if (!confirm('確定要刪除整個大項嗎？')) return;
    PackingState.update(function (data) {
      const trip = data.trips[data.currentTripId];
      trip.packingList = trip.packingList.filter(function (main) { return main.id !== mainId; });
    });
    renderAll();
  }

  function addSub(mainId) {
    const input = document.getElementById('newSubCatName_' + mainId);
    const nameCheck = PackingRules.requireText(input ? input.value : '', '小項名稱');
    if (!nameCheck.ok) return alert(nameCheck.message);
    PackingState.update(function (data) {
      const main = findMain(data, mainId);
      if (main) main.subCategories.push({ id: PackingState.newId('s_'), name: nameCheck.value, items: [] });
    });
    renderAll();
  }

  function renameSub(mainId, subId) {
    const sub = findSub(PackingState.data, mainId, subId);
    if (!sub) return;
    const title = document.querySelector('.sub-title[data-sub="' + CSS.escape(subId) + '"]');
    const text = title && title.querySelector('.sub-title-text');
    beginInlineEdit(title, text, sub.name, '小項名稱', function (value) {
      PackingState.update(function (data) {
        const target = findSub(data, mainId, subId);
        if (target) target.name = value;
      });
    });
  }

  /** 名稱或重量改了之後，只更新畫面上這件裝備和重量數字，不重畫選取區。 */
  function syncGear(gearId) {
    const gear = GearWarehouse.find(gearId);
    if (!gear) return;
    const id = CSS.escape(gearId);
    const label = GearWarehouse.icon(gear.name) + ' ' + gear.name;
    document.querySelectorAll('[data-repo-label="' + id + '"]').forEach(function (el) {
      const nameNode = el.querySelector('b');
      if (nameNode) nameNode.textContent = label;
      else el.textContent = label;
    });
    document.querySelectorAll('[data-unit-weight="' + id + '"]').forEach(function (el) {
      el.textContent = WeightChart.format(gear.weight, 2) + ' g';
    });
    document.querySelectorAll('[data-line-weight="' + id + '"]').forEach(function (el) {
      const count = Number(el.getAttribute('data-count')) || 1;
      el.textContent = WeightChart.format(gear.weight * count, 1) + 'g';
    });
    document.querySelectorAll('.phone-gear-row[data-gear-id="' + id + '"]').forEach(function (row) {
      const nameEl = row.querySelector('.phone-gear-name');
      const weightEl = row.querySelector('.phone-gear-weight');
      if (nameEl) {
        const mark = nameEl.querySelector('.phone-on-list');
        const kept = mark ? mark.cloneNode(true) : null;
        nameEl.textContent = label;
        if (kept) nameEl.appendChild(kept);
      }
      if (weightEl) weightEl.textContent = WeightChart.format(gear.weight, 1) + 'g';
    });
    document.querySelectorAll('.pool-gear-icon[data-gear-id="' + id + '"]').forEach(function (el) {
      el.textContent = GearWarehouse.icon(gear.name);
    });
    document.querySelectorAll('[data-weight-main]').forEach(function (el) {
      const main = findMain(PackingState.data, el.getAttribute('data-weight-main'));
      if (main) el.textContent = WeightChart.format(WeightChart.rawMain(main), 1) + 'g';
    });
    document.querySelectorAll('[data-weight-sub]').forEach(function (el) {
      let found = null;
      currentList().forEach(function (main) {
        main.subCategories.forEach(function (sub) {
          if (sub.id === el.getAttribute('data-weight-sub')) found = { main: main, sub: sub };
        });
      });
      if (found) el.textContent = WeightChart.format(WeightChart.rawSub(found.sub), 1) + 'g';
    });
    document.querySelectorAll('[data-group-main]').forEach(function (el) {
      const main = findMain(PackingState.data, el.getAttribute('data-group-main'));
      if (main) el.textContent = '👤 人均: ' + WeightChart.format(WeightChart.personalMain(main), 1) + 'g (' + main.groupPeopleCount + '人分攤)';
    });
    WeightChart.render();
  }

  function deleteSub(mainId, subId) {
    if (!confirm('確定要刪除此小項嗎？')) return;
    PackingState.update(function (data) {
      const main = findMain(data, mainId);
      if (main) main.subCategories = main.subCategories.filter(function (sub) { return sub.id !== subId; });
    });
    renderAll();
  }

  function toggleSub(subId) {
    PackingState.update(function (data) {
      data.collapsedSubs[subId] = !data.collapsedSubs[subId];
    });
    renderAll();
  }

  function setAllCollapsed(shouldCollapse) {
    PackingState.update(function (data) {
      data.trips[data.currentTripId].packingList.forEach(function (main) {
        main.subCategories.forEach(function (sub) {
          data.collapsedSubs[sub.id] = shouldCollapse;
        });
      });
    });
    renderAll();
  }

  function applyAction(result) {
    if (!result.ok) {
      alert(result.message);
      renderAll();
      return;
    }
    PackingState.replace(result.state);
    renderAll();
  }

  function toggleGroup(mainId, checked) {
    applyAction(PackingActions.setGroupShare(PackingState.data, mainId, { enabled: !!checked }));
  }

  function setGroupPeople(mainId, raw) {
    applyAction(PackingActions.setGroupShare(PackingState.data, mainId, { enabled: true, people: raw }));
  }

  function updateNote(mainId, subId, index, text) {
    PackingState.update(function (data) {
      const sub = findSub(data, mainId, subId);
      const item = sub && sub.items[Number(index)];
      if (item) item.note = String(text ?? '').trim();
    });
  }

  function stepCount(mainId, subId, index, delta) {
    const sub = findSub(PackingState.data, mainId, subId);
    const item = sub && sub.items[Number(index)];
    if (!item) return;
    updateCount(mainId, subId, index, item.count + Number(delta));
  }

  function updateCount(mainId, subId, index, raw) {
    const count = PackingRules.clampCount(raw);
    PackingState.update(function (data) {
      const sub = findSub(data, mainId, subId);
      const item = sub && sub.items[Number(index)];
      if (item) item.count = count;
    });
    renderAll();
  }

  function removeFromList(mainId, subId, index) {
    PackingState.update(function (data) {
      const sub = findSub(data, mainId, subId);
      if (sub) sub.items.splice(Number(index), 1);
    });
    renderAll();
  }

  /** R7：同一小項的同一裝備只加數量。判斷在 PackingActions.addGearToList。 */
  function addGear(mainId, subId, gearId) {
    const result = PackingActions.addGearToList(PackingState.data, mainId, subId, gearId);
    if (!result.ok) {
      alert(result.message);
      return result;
    }
    PackingState.replace(result.state);
    renderAll();
    return result;
  }

  return {
    color: color,
    tint: tint,
    currentTrip: currentTrip,
    currentList: currentList,
    renderSelect: renderSelect,
    renderHeader: renderHeader,
    renderList: renderList,
    switchTrip: switchTrip,
    openNewTripModal: openNewTripModal,
    noteTripSource: noteTripSource,
    closeNewTripModal: closeNewTripModal,
    submitNewTrip: submitNewTrip,
    deleteCurrentTrip: deleteCurrentTrip,
    renameTripTitle: renameTripTitle,
    addMain: addMain,
    renameMain: renameMain,
    deleteMain: deleteMain,
    addSub: addSub,
    renameSub: renameSub,
    deleteSub: deleteSub,
    toggleSub: toggleSub,
    setAllCollapsed: setAllCollapsed,
    toggleGroup: toggleGroup,
    setGroupPeople: setGroupPeople,
    updateNote: updateNote,
    stepCount: stepCount,
    updateCount: updateCount,
    removeFromList: removeFromList,
    addGear: addGear,
    syncGear: syncGear
  };
})();
