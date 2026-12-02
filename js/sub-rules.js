/**
 * 副程式5：限制規則區
 * 旅行清單、倉庫、性質、選取、重量統計、匯出匯入都要經過這裡。
 * 畫面文字靠 R13 跳脫；存檔前靠 sanitize 把結構拉回這些規則。
 */
window.PackingRules = (function () {
  const catalog = [
    { id: 'R1', text: '系統至少保留一個旅行清單。' },
    { id: 'R2', text: '行程、大項、小項、裝備、性質的名稱不可為空白。' },
    { id: 'R3', text: '裝備重量必須是大於等於 0 的數字。' },
    { id: 'R4', text: '清單內裝備數量必須是大於等於 1 的整數。' },
    { id: 'R5', text: '開啟團體均分時，分攤人數至少 2 人；關閉時人數回到 1，重量不攤分。' },
    { id: 'R6', text: '性質標籤不可重複。' },
    { id: 'R7', text: '同一小項再次加入同一裝備時，合併為數量加一，不新增第二列。' },
    { id: 'R8', text: '個人分攤重量等於大項原始重量除以分攤人數；只有團體均分且人數大於 1 才除。' },
    { id: 'R9', text: '從倉庫刪除裝備時，所有行程裡對它的引用一併移除。' },
    { id: 'R10', text: '匯入可以是目前清單快照，或含有 trips 的整包備份。兩者都合併進現有資料，不覆蓋其他行程；缺少行程或倉庫欄位則拒絕，通過後仍要結構校正。' },
    { id: 'R11', text: '目前行程必須存在；若遺失則改指向第一個行程。' },
    { id: 'R12', text: '裝備只能加入目前行程中已存在的小項。' },
    { id: 'R13', text: '寫入畫面的使用者文字必須先跳脫。' },
    { id: 'R14', text: '刪除性質時，倉庫內所有裝備同步移除該標籤。' },
    { id: 'R15', text: '清單引用的裝備必須存在於倉庫，遺失的引用在校正時移除。' },
    { id: 'R16', text: 'Firebase 尚未連結。資料只存在這台瀏覽器，匯出檔是備份。' }
  ];

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function requireText(value, label) {
    const text = String(value ?? '').trim();
    if (!text) return { ok: false, message: '請輸入' + label + '。' };
    return { ok: true, value: text };
  }

  function normalizeWeight(value) {
    if (value === '' || value === null || value === undefined) return { ok: true, value: 0 };
    const number = typeof value === 'number' ? value : parseFloat(value);
    if (!Number.isFinite(number)) return { ok: false, message: '重量必須是數字。' };
    if (number < 0) return { ok: false, message: '重量不可小於 0。' };
    return { ok: true, value: number };
  }

  function clampWeight(value) {
    const number = typeof value === 'number' ? value : parseFloat(value);
    if (!Number.isFinite(number) || number < 0) return 0;
    return number;
  }

  function clampCount(value) {
    const number = parseInt(value, 10);
    if (!Number.isFinite(number) || number < 1) return 1;
    return number;
  }

  function normalizeGroupPeople(value) {
    const number = parseInt(value, 10);
    if (!Number.isFinite(number) || number < 2) {
      return { ok: false, message: '團體均分至少要 2 人。' };
    }
    return { ok: true, value: number };
  }

  function uniqueStrings(list) {
    const seen = new Set();
    const result = [];
    (Array.isArray(list) ? list : []).forEach(function (item) {
      const text = String(item ?? '').trim();
      if (!text || seen.has(text)) return;
      seen.add(text);
      result.push(text);
    });
    return result;
  }

  function checkPropertyName(name, properties) {
    const text = requireText(name, '性質名稱');
    if (!text.ok) return text;
    if ((properties || []).includes(text.value)) {
      return { ok: false, message: '此性質已存在。' };
    }
    return text;
  }

  function keepKnownProps(catalogNames, props) {
    const known = new Set(catalogNames || []);
    return uniqueStrings(props).filter(function (name) { return known.has(name); });
  }

  function canDeleteTrip(state) {
    const count = state && state.trips ? Object.keys(state.trips).length : 0;
    if (count <= 1) return { ok: false, message: '系統內必須保留至少一個行程打包清單！' };
    return { ok: true };
  }

  function checkTarget(state, targetValue) {
    if (!targetValue || String(targetValue).indexOf('|') === -1) {
      return { ok: false, message: '請先建立小項分類' };
    }
    const parts = String(targetValue).split('|');
    const trip = state.trips && state.trips[state.currentTripId];
    const main = trip && trip.packingList.find(function (item) { return item.id === parts[0]; });
    const sub = main && main.subCategories.find(function (item) { return item.id === parts[1]; });
    if (!sub) return { ok: false, message: '選擇的分類不存在，請重新選擇。' };
    return { ok: true, mainId: parts[0], subId: parts[1] };
  }

  /** R8：個人分攤重量 */
  function shareWeight(raw, mainCat) {
    const people = parseInt(mainCat && mainCat.groupPeopleCount, 10);
    if (mainCat && mainCat.isGroupGear && people > 1) return raw / people;
    return raw;
  }

  function removeGearEverywhere(data, gearId) {
    data.gearRepository = data.gearRepository.filter(function (gear) { return gear.id !== gearId; });
    Object.keys(data.trips).forEach(function (tripId) {
      data.trips[tripId].packingList.forEach(function (main) {
        main.subCategories.forEach(function (sub) {
          sub.items = sub.items.filter(function (item) { return item.repoId !== gearId; });
        });
      });
    });
  }

  function removeProperty(data, name) {
    data.properties = data.properties.filter(function (item) { return item !== name; });
    data.gearRepository.forEach(function (gear) {
      gear.props = (gear.props || []).filter(function (item) { return item !== name; });
    });
  }

  function sanitize(stateObj) {
    const state = stateObj && typeof stateObj === 'object' && !Array.isArray(stateObj) ? stateObj : {};

    if (!state.collapsedSubs || typeof state.collapsedSubs !== 'object' || Array.isArray(state.collapsedSubs)) {
      state.collapsedSubs = {};
    }
    const rawChecks = state.checkedItems && typeof state.checkedItems === 'object' && !Array.isArray(state.checkedItems)
      ? state.checkedItems
      : {};
    const checks = {};
    Object.keys(rawChecks).forEach(function (key) {
      if (rawChecks[key]) checks[String(key)] = true;
    });
    state.checkedItems = checks;
    state.properties = uniqueStrings(state.properties);

    state.gearRepository = (Array.isArray(state.gearRepository) ? state.gearRepository : [])
      .filter(function (gear) { return gear && typeof gear === 'object' && gear.id; })
      .map(function (gear) {
        return {
          id: String(gear.id),
          name: String(gear.name ?? '').trim() || '未命名裝備',
          weight: clampWeight(gear.weight),
          props: uniqueStrings(gear.props),
          lastSelectedTarget: typeof gear.lastSelectedTarget === 'string' ? gear.lastSelectedTarget : '',
          fromStarter: !!gear.fromStarter
        };
      });

    if (!state.trips || typeof state.trips !== 'object' || Array.isArray(state.trips) || Object.keys(state.trips).length === 0) {
      state.trips = { t1: { title: '我的當前打包清單', packingList: [] } };
    }

    const gearIds = new Set(state.gearRepository.map(function (gear) { return gear.id; }));

    Object.keys(state.trips).forEach(function (tripId) {
      const trip = state.trips[tripId];
      if (!trip || typeof trip !== 'object' || Array.isArray(trip)) {
        state.trips[tripId] = { title: '未命名清單', packingList: [] };
        return;
      }
      trip.title = String(trip.title ?? '').trim() || '未命名清單';
      trip.packingList = (Array.isArray(trip.packingList) ? trip.packingList : [])
        .filter(function (main) { return main && main.id; })
        .map(function (main) {
          const isGroup = !!main.isGroupGear;
          let people = parseInt(main.groupPeopleCount, 10);
          if (!Number.isFinite(people) || people < 1) people = 1;
          if (isGroup && people < 2) people = 2;
          if (!isGroup) people = 1;
          return {
            id: String(main.id),
            name: String(main.name ?? '').trim() || '未命名大項',
            isGroupGear: isGroup,
            groupPeopleCount: people,
            subCategories: (Array.isArray(main.subCategories) ? main.subCategories : [])
              .filter(function (sub) { return sub && sub.id; })
              .map(function (sub) {
                return {
                  id: String(sub.id),
                  name: String(sub.name ?? '').trim() || '未命名小項',
                  items: (Array.isArray(sub.items) ? sub.items : [])
                    .filter(function (item) { return item && gearIds.has(String(item.repoId)); })
                    .map(function (item) {
                      return {
                        repoId: String(item.repoId),
                        count: clampCount(item.count),
                        note: String(item.note ?? '')
                      };
                    })
                };
              })
          };
        });
    });

    if (!state.currentTripId || !state.trips[state.currentTripId]) {
      state.currentTripId = Object.keys(state.trips)[0];
    }

    const validChecks = {};
    Object.keys(state.trips).forEach(function (tripId) {
      state.trips[tripId].packingList.forEach(function (main) {
        main.subCategories.forEach(function (sub) {
          sub.items.forEach(function (item) {
            validChecks[tripId + '|' + sub.id + '|' + item.repoId] = true;
          });
        });
      });
    });
    Object.keys(state.checkedItems).forEach(function (key) {
      if (!validChecks[key]) delete state.checkedItems[key];
    });
    return state;
  }

  function validateImport(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, message: '檔案損毀或非合法的 JSON 格式。' };
    }
    if (!parsed.currentTripId || !parsed.trips || !Array.isArray(parsed.gearRepository)) {
      return { ok: false, message: '備份檔案缺少核心系統節點欄位（如 trips 或 gearRepository）。' };
    }
    return { ok: true, value: sanitize(parsed) };
  }

  return {
    catalog: catalog,
    escapeHtml: escapeHtml,
    requireText: requireText,
    normalizeWeight: normalizeWeight,
    clampCount: clampCount,
    normalizeGroupPeople: normalizeGroupPeople,
    checkPropertyName: checkPropertyName,
    keepKnownProps: keepKnownProps,
    canDeleteTrip: canDeleteTrip,
    checkTarget: checkTarget,
    shareWeight: shareWeight,
    removeGearEverywhere: removeGearEverywhere,
    removeProperty: removeProperty,
    sanitize: sanitize,
    validateImport: validateImport
  };
})();
