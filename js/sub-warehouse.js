/**
 * 副程式1：裝備倉庫區
 * 保管裝備本體（名稱、重量、性質），以及性質目錄的畫面。
 * 性質的新增與刪除交給 PropertyFns；從倉庫刪除交給 PackingActions.deleteGear。
 */
window.GearWarehouse = (function () {
  function list() {
    return PackingState.data.gearRepository;
  }

  function find(id) {
    return list().find(function (gear) { return gear.id === id; });
  }

  function icon(name) {
    if (!name) return '🦮';
    if (name.includes('羽絨外套')) return '🧥';
    if (name.includes('帳') || name.includes('客廳') || name.includes('天幕')) return '⛺';
    if (name.includes('睡袋') || name.includes('睡墊') || name.includes('充氣墊')) return '🛌';
    if (name.includes('襪')) return '🧦';
    if (name.includes('鞋') || name.includes('越野鞋') || name.includes('跑鞋')) return '👟';
    if (name.includes('雨衣')) return '☔';
    if (name.includes('衣') || name.includes('風衣') || name.includes('排汗') || name.includes('底層')) return '👕';
    if (name.includes('褲') || name.includes('短褲') || name.includes('緊身褲')) return '🩳';
    if (name.includes('帽') || name.includes('頭巾')) return '🧢';
    if (name.includes('手套')) return '🤚';
    if (name.includes('包') || name.includes('背包') || name.includes('野跑背心')) return '🏔️';
    if (name.includes('杖') || name.includes('登山杖')) return '🦯';
    if (name.includes('燈') || name.includes('頭燈') || name.includes('營燈')) return '🔦';
    if (name.includes('電') || name.includes('行動電源') || name.includes('線')) return '🔋';
    if (name.includes('錶') || name.includes('GPS')) return '⌚';
    if (name.includes('爐') || name.includes('攻頂爐')) return '🔥';
    if (name.includes('鍋') || name.includes('鈦碗') || name.includes('杯') || name.includes('餐具')) return '🥣';
    if (name.includes('瓦斯')) return '🛢️';
    if (name.includes('水') || name.includes('濾水') || name.includes('軟水袋') || name.includes('水壺')) return '💧';
    if (name.includes('藥') || name.includes('急救')) return '🩹';
    if (name.includes('刷') || name.includes('膏') || name.includes('肥皂') || name.includes('毛巾')) return '🪥';
    if (name.includes('刀') || name.includes('剪') || name.includes('工具')) return '🛠️';
    if (name.includes('證') || name.includes('錢') || name.includes('護照')) return '💳';
    return '🦮';
  }

  function renderPropertyList() {
    const container = document.getElementById('propertyContainer');
    if (!container) return;
    const esc = PackingRules.escapeHtml;
    container.innerHTML = PackingState.data.properties.map(function (name) {
      return '<span class="property-list-item"># ' + esc(name) +
        '<button type="button" class="delete-prop-btn" data-name="' + esc(name) + '" onclick="GearWarehouse.removeProperty(this.dataset.name)">×</button></span>';
    }).join('');
  }

  function renderNewGearChecks() {
    const container = document.getElementById('gearPropertyCheckboxes');
    if (!container) return;
    const esc = PackingRules.escapeHtml;
    container.innerHTML = PackingState.data.properties.map(function (name) {
      return '<label style="font-size: 13px; margin-right: 8px; user-select:none;"><input type="checkbox" value="' + esc(name) + '" class="gear-prop-cb"> ' + esc(name) + '</label>';
    }).join('');
  }

  function addPropertyFromForm() {
    const input = document.getElementById('newPropertyName');
    const result = PropertyFns.add(PackingState.data.properties, input ? input.value : '');
    if (!result.ok) return alert(result.message);
    PackingState.update(function (data) { data.properties = result.properties; });
    if (input) input.value = '';
    renderAll();
  }

  function removeProperty(name) {
    if (!confirm('確定要刪除「' + name + '」這個性質標籤嗎？')) return;
    const result = PropertyFns.remove(PackingState.data, name);
    PackingState.replace(result.state);
    const filter = document.getElementById('filterPropertySelect');
    if (filter && filter.value === name) filter.value = 'all';
    renderAll();
  }

  function createFromForm() {
    const nameEl = document.getElementById('gearName');
    const weightEl = document.getElementById('gearWeight');
    const nameCheck = PackingRules.requireText(nameEl ? nameEl.value : '', '裝備名稱');
    if (!nameCheck.ok) return alert('請輸入裝備名稱');
    const weightCheck = PackingRules.normalizeWeight(weightEl ? weightEl.value : '');
    if (!weightCheck.ok) return alert(weightCheck.message);

    const selected = Array.from(document.querySelectorAll('.gear-prop-cb:checked')).map(function (box) { return box.value; });
    const props = PackingRules.keepKnownProps(PackingState.data.properties, selected);

    PackingState.update(function (data) {
      data.gearRepository.push({
        id: PackingState.newId('g_'),
        name: nameCheck.value,
        weight: weightCheck.value,
        props: props,
        lastSelectedTarget: ''
      });
    });
    if (nameEl) nameEl.value = '';
    if (weightEl) weightEl.value = '';
    renderAll();
  }

  function rename(id, value) {
    const nameCheck = PackingRules.requireText(value, '裝備名稱');
    if (!nameCheck.ok) {
      alert('請輸入裝備名稱');
      renderAll();
      return;
    }
    PackingState.update(function (data) {
      const gear = data.gearRepository.find(function (item) { return item.id === id; });
      if (gear) gear.name = nameCheck.value;
    });
    renderAll();
  }

  function setWeight(id, value) {
    const weightCheck = PackingRules.normalizeWeight(value);
    if (!weightCheck.ok) {
      alert(weightCheck.message);
      renderAll();
      return;
    }
    PackingState.update(function (data) {
      const gear = data.gearRepository.find(function (item) { return item.id === id; });
      if (gear) gear.weight = weightCheck.value;
    });
    renderAll();
  }

  function setProps(id, props) {
    const allowed = PackingRules.keepKnownProps(PackingState.data.properties, props);
    PackingState.update(function (data) {
      const gear = data.gearRepository.find(function (item) { return item.id === id; });
      if (gear) gear.props = allowed;
    });
    renderAll();
  }

  function rememberTarget(id, targetValue) {
    const target = PackingRules.checkTarget(PackingState.data, targetValue);
    if (!target.ok) return;
    PackingState.update(function (data) {
      const gear = data.gearRepository.find(function (item) { return item.id === id; });
      if (gear) gear.lastSelectedTarget = targetValue;
    });
  }

  /** R9：倉庫刪除會清掉每個行程裡的引用。實際刪除在 PackingActions.deleteGear。 */
  function remove(id) {
    if (!confirm('確定要將此裝備從倉庫永久刪除嗎？')) return;
    const result = PackingActions.deleteGear(PackingState.data, id);
    PackingState.replace(result.state);
    renderAll();
  }

  return {
    list: list,
    find: find,
    icon: icon,
    renderPropertyList: renderPropertyList,
    renderNewGearChecks: renderNewGearChecks,
    addPropertyFromForm: addPropertyFromForm,
    removeProperty: removeProperty,
    createFromForm: createFromForm,
    rename: rename,
    setWeight: setWeight,
    setProps: setProps,
    rememberTarget: rememberTarget,
    remove: remove
  };
})();
