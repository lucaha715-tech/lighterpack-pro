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

  /**
   * 依名稱關鍵字挑圖示。越具體的詞要排越前面，
   * 避免「水」「包」「衣」這類短字先配到錯的圖。
   */
  var iconRules = [
    ['🛂', ['護照']],
    ['🎫', ['機票', '車票', '門票']],
    ['🪪', ['身分證', '健保卡', '簽證', '證照', '保險']],
    ['💳', ['信用卡', '現金', '外幣', '錢']],
    ['📱', ['手機', '電話']],
    ['📷', ['相機', '攝影機']],
    ['🎧', ['耳機']],
    ['🔌', ['轉換插頭', '插頭', '轉接頭']],
    ['🔋', ['行動電源', '充電', '電池', '電源', '傳輸線']],
    ['⌚', ['手錶', '錶', 'GPS', '衛星定位']],
    ['📻', ['對講機']],
    ['🧭', ['指南針', '地圖']],
    ['⛑️', ['頭盔']],
    ['🥽', ['雪鏡', '太陽眼鏡', '墨鏡', '蛙鏡', '面鏡']],
    ['👓', ['眼鏡']],
    ['🤿', ['潛水', '呼吸管', '蛙鞋', '防寒衣']],
    ['⛷️', ['滑雪', '雪板', '雪杖', '雪衣', '雪褲']],
    ['♨️', ['暖暖包', '懷爐']],
    ['☔', ['雨衣', '雨褲']],
    ['☂️', ['雨傘', '折疊傘', '傘']],
    ['🧴', ['防曬', '乳液', '洗面乳']],
    ['🩹', ['急救', '藥', '繃帶', 'OK繃']],
    ['😷', ['口罩']],
    ['🪥', ['牙刷', '牙膏', '肥皂', '毛巾', '浴巾']],
    ['🧻', ['衛生紙', '濕紙巾']],
    ['👙', ['泳衣', '泳褲']],
    ['👜', ['睡袋套']],
    ['🛌', ['睡袋', '睡墊', '充氣墊', '枕頭']],
    ['🧥', ['羽絨', '外套', '風衣']],
    ['🩲', ['內衣', '內褲']],
    ['👕', ['排汗', '底層', '羊毛', '衣']],
    ['🩳', ['短褲', '緊身褲', '雪褲', '褲']],
    ['🧦', ['襪']],
    ['🩴', ['拖鞋', '涼鞋']],
    ['🥾', ['登山鞋', '雪靴', '靴']],
    ['👟', ['越野鞋', '跑鞋', '鞋']],
    ['🧤', ['手套']],
    ['🧢', ['毛帽', '遮陽帽', '頭套巾', '頭套', '頭巾', '帽']],
    ['🧣', ['圍巾', '脖圍']],
    ['🎒', ['背包', '登山包', '腰包']],
    ['👜', ['睡袋套', '防水袋', '收納袋', '袋']],
    ['🦺', ['背心']],
    ['⛺', ['帳篷', '天幕', '客廳', '地布', '帳']],
    ['🔦', ['頭燈', '營燈', '燈']],
    ['🦯', ['登山杖', '杖']],
    ['🔥', ['攻頂爐', '爐']],
    ['💧', ['濾水', '淨水', '軟水袋', '水袋', '水壺', '水瓶', '水杯', '飲水']],
    ['🥣', ['鍋', '鈦碗', '碗', '杯子', '杯', '餐具', '湯匙', '叉子']],
    ['🛢️', ['瓦斯', '燃料', '酒精爐', '酒精']],
    ['🥫', ['行動糧', '糧食', '食物', '零食']],
    ['🪢', ['風繩', '繩']],
    ['🛠️', ['多功能工具', '工具', '刀子', '刀', '剪刀', '剪']],
    ['📣', ['哨子']],
    ['📌', ['營釘', '地釘']]
  ];

  function icon(name) {
    if (!name) return '🦮';
    var text = String(name);
    for (var i = 0; i < iconRules.length; i++) {
      var keys = iconRules[i][1];
      for (var j = 0; j < keys.length; j++) {
        if (text.indexOf(keys[j]) !== -1) return iconRules[i][0];
      }
    }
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

  function field(selector, id) {
    return document.querySelector(selector + '[data-gear-id="' + CSS.escape(id) + '"]');
  }

  function rename(id, value) {
    const gear = find(id);
    const nameCheck = PackingRules.requireText(value, '裝備名稱');
    const input = field('.compact-input-name', id);
    if (!nameCheck.ok) {
      alert('請輸入裝備名稱');
      if (input && gear) input.value = gear.name;
      return;
    }
    PackingState.update(function (data) {
      const target = data.gearRepository.find(function (item) { return item.id === id; });
      if (target) target.name = nameCheck.value;
    });
    if (input && document.activeElement !== input) input.value = nameCheck.value;
    TripList.syncGear(id);
  }

  function setWeight(id, value) {
    const gear = find(id);
    const weightCheck = PackingRules.normalizeWeight(value);
    const input = field('.compact-input-weight', id);
    if (!weightCheck.ok) {
      alert(weightCheck.message);
      if (input && gear) input.value = String(gear.weight);
      return;
    }
    PackingState.update(function (data) {
      const target = data.gearRepository.find(function (item) { return item.id === id; });
      if (target) target.weight = weightCheck.value;
    });
    if (input && document.activeElement !== input) input.value = String(weightCheck.value);
    TripList.syncGear(id);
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
