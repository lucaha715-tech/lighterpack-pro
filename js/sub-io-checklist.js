/**
 * 清點畫面，以及匯出、匯入按鈕。
 * 匯出內容由 PackingActions.exportCurrentTrip 決定，只含目前清單。
 * 匯入交給 PackingActions.importSnapshot，合併進現有資料。
 * 勾選寫進 checkedItems，收折或重畫後還在。
 */
window.ChecklistIO = (function () {
  let active = false;
  let printing = false;
  let printWasOff = false;

  function isOn() {
    return active;
  }

  function setEditingChrome(editing) {
    document.body.classList.toggle('is-checklist', !editing);
    const button = document.getElementById('toggleChecklistBtn');
    if (button) {
      button.className = editing ? 'btn-sm btn-success' : 'btn-sm btn-danger';
      button.textContent = editing ? '📋 開始清點打包' : '🛠️ 返回編輯模式';
    }
  }

  function setOn(next) {
    next = !!next;
    if (active === next) {
      setEditingChrome(!active);
      return;
    }
    active = next;
    setEditingChrome(!active);
    if (active) renderChecklist();
    else TripList.renderList();
    if (window.Layout) Layout.noteChecklist(active);
  }

  function exitToEditor() {
    setOn(false);
  }

  function toggle() {
    setOn(!active);
  }

  function renderChecklist() {
    const container = document.getElementById('packingListContainer');
    if (!container) return;
    const list = TripList.currentList();
    if (list.length === 0) {
      container.innerHTML = '<p style="color: #5d4037; padding:20px;">當前清單無裝備分類。</p>';
      return;
    }

    const esc = PackingRules.escapeHtml;
    let html = '<p style="margin: 0 0 12px 0; font-size:14px; color:#6d4c41;">🌲 <b>全階梯樹狀清點模式</b>：</p><div class="step-checklist-container">';
    let rowCount = 0;

    const tripId = PackingState.data.currentTripId;
    const checks = PackingState.data.checkedItems || {};
    list.forEach(function (main, mainIndex) {
      const shared = WeightChart.personalMain(main);
      html +=
        '<div class="step-main-row" style="background-color: ' + TripList.tint(TripList.color(mainIndex), 0.25) + '; color: var(--text);">' +
          '📁 ' + esc(main.name) +
          ' <span style="font-size:12px; font-weight:normal; opacity:0.8;">(分攤分區重: ' + WeightChart.format(shared, 1) + 'g ' + (main.isGroupGear ? '👥均分' : '') + ')</span>' +
        '</div><div class="step-sub-section">';

      main.subCategories.forEach(function (sub) {
        const collapsed = printing ? false : !!PackingState.data.collapsedSubs[sub.id];
        html +=
          '<div class="step-sub-row">' +
            (printing ? '' : '<button type="button" class="fold-btn" data-sub="' + esc(sub.id) + '" onclick="TripList.toggleSub(this.dataset.sub)">' + (collapsed ? '[＋ 展開]' : '[－ 收折]') + '</button>') +
            '<span class="step-sub-name">📂 ' + esc(sub.name) + '</span>' +
            '<span class="weight-badge" data-weight-sub="' + esc(sub.id) + '" style="background-color:#8c6239;">' + WeightChart.format(WeightChart.rawSub(sub), 1) + 'g</span>' +
          '</div>';

        if (collapsed) return;
        sub.items.forEach(function (item) {
          const gear = GearWarehouse.find(item.repoId);
          if (!gear) return;
          rowCount += 1;
          const key = PackingActions.checkKey(tripId, sub.id, item.repoId);
          const on = !!checks[key];
          html +=
            '<div class="step-gear-row' + (on ? ' checked-bg' : '') + '" data-key="' + esc(key) + '">' +
              '<div class="step-gear-main">' +
                '<input type="checkbox" style="transform: scale(1.2); cursor:pointer; flex-shrink:0;" data-key="' + esc(key) + '" ' + (on ? 'checked' : '') + ' onchange="ChecklistIO.toggleRow(this.dataset.key, this.checked)">' +
                '<span class="gear-text-node' + (on ? ' checked-text' : '') + '" data-repo-label="' + esc(item.repoId) + '"><b>' + GearWarehouse.icon(gear.name) + ' ' + esc(gear.name) + '</b> x ' + item.count + '</span>' +
              '</div>' +
              '<div class="step-gear-side">' +
                '<span class="step-gear-note">' + (item.note ? '✍️ ' + esc(item.note) : '') + '</span>' +
                '<b data-line-weight="' + esc(item.repoId) + '" data-count="' + item.count + '">' + WeightChart.format(gear.weight * item.count, 1) + 'g</b>' +
              '</div>' +
            '</div>';
        });
        if (sub.items.length === 0) {
          html += '<div style="font-size:12px; color:#94a3b8; padding:4px 24px;">(此分類下無任何裝備)</div>';
        }
      });
      html += '</div>';
    });

    html += '</div>';
    container.innerHTML = html;
  }

  function toggleRow(key, isChecked) {
    const result = PackingActions.setChecked(PackingState.data, key, isChecked);
    if (!result.ok) return;
    PackingState.replace(result.state);
    const row = document.querySelector('.step-gear-row[data-key="' + CSS.escape(key) + '"]');
    if (!row) return;
    const textNode = row.querySelector('.gear-text-node');
    row.classList.toggle('checked-bg', !!isChecked);
    if (textNode) textNode.classList.toggle('checked-text', !!isChecked);
  }

  function exportData() {
    const result = PackingActions.exportCurrentTrip(PackingState.data);
    if (!result.ok) return alert(result.message);
    const link = document.createElement('a');
    link.href = 'data:text/json;charset=utf-8,' + encodeURIComponent(result.text);
    link.download = result.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function applyImported(parsed) {
    const result = PackingActions.importSnapshot(PackingState.data, parsed, PackingState.newId);
    if (!result.ok) {
      alert('❌ 匯入失敗！\n原因：' + result.message);
      return;
    }
    PackingState.replace(result.state);
    exitToEditor();
    renderAll();
    alert(result.message);
  }

  function importData(event) {
    const file = event.target.files ? event.target.files[0] : null;
    event.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (loadEvent) {
      try {
        applyImported(JSON.parse(loadEvent.target.result));
      } catch (error) {
        alert('❌ 匯入失敗！\n原因：' + (error.message || '未知錯誤'));
      }
    };
    reader.readAsText(file);
  }

  function preparePrint() {
    printing = true;
    if (!active) {
      printWasOff = true;
      setOn(true);
      return;
    }
    renderChecklist();
  }

  function finishPrint() {
    const restoreEditor = printWasOff;
    printing = false;
    printWasOff = false;
    if (restoreEditor) setOn(false);
    else if (active) renderChecklist();
  }

  window.addEventListener('beforeprint', preparePrint);
  window.addEventListener('afterprint', finishPrint);

  return {
    isOn: isOn,
    setOn: setOn,
    exitToEditor: exitToEditor,
    toggle: toggle,
    renderChecklist: renderChecklist,
    toggleRow: toggleRow,
    exportData: exportData,
    importData: importData,
    preparePrint: preparePrint,
    finishPrint: finishPrint
  };
})();
