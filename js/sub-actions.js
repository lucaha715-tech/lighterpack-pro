/**
 * 使用案例：篩選、加入清單、刪除裝備、匯出、匯入、均分、清點勾選。
 * 每個函式只看參數、回傳結果，不讀畫面、不跳提示、不自己存檔。
 * 副程式3的選取動作和副程式7的匯入都從這裡出去。
 */
window.PackingActions = (function () {
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function currentTrip(state) {
    return state && state.trips ? state.trips[state.currentTripId] : null;
  }

  function findMain(state, mainId) {
    const trip = currentTrip(state);
    if (!trip || !Array.isArray(trip.packingList)) return null;
    return trip.packingList.find(function (main) { return main.id === mainId; }) || null;
  }

  function findSub(state, mainId, subId) {
    const main = findMain(state, mainId);
    if (!main) return null;
    return main.subCategories.find(function (sub) { return sub.id === subId; }) || null;
  }

  /** 篩選。filterValue：all、unclassified，或性質名稱。 */
  function filterGear(gearList, filterValue) {
    const list = Array.isArray(gearList) ? gearList : [];
    const filter = filterValue || 'all';
    return list.filter(function (gear) {
      const props = gear && Array.isArray(gear.props) ? gear.props : [];
      if (filter === 'all') return true;
      if (filter === 'unclassified') return props.length === 0;
      return props.indexOf(filter) !== -1;
    });
  }

  /**
   * 加入目前行程的小項。同一小項已有這件裝備時，數量加一。
   * 回傳 { ok, message?, state }。失敗時 state 是傳入的那一份。
   */
  function addGearToList(state, mainId, subId, gearId) {
    const next = clone(state);
    const target = PackingRules.checkTarget(next, String(mainId) + '|' + String(subId));
    if (!target.ok) return { ok: false, message: target.message, state: state };
    const gear = (next.gearRepository || []).find(function (item) { return item.id === gearId; });
    if (!gear) return { ok: false, message: '找不到此裝備。', state: state };
    const sub = findSub(next, mainId, subId);
    if (!sub) return { ok: false, message: '選擇的分類不存在，請重新選擇。', state: state };
    const existing = sub.items.find(function (item) { return item.repoId === gearId; });
    if (existing) existing.count += 1;
    else sub.items.push({ repoId: gearId, count: 1, note: '' });
    gear.lastSelectedTarget = String(mainId) + '|' + String(subId);
    return { ok: true, state: PackingRules.sanitize(next) };
  }

  /** 從倉庫刪除裝備，並拿掉所有行程與清點勾選裡的引用。 */
  function deleteGear(state, gearId) {
    const next = clone(state);
    PackingRules.removeGearEverywhere(next, gearId);
    const suffix = '|' + String(gearId);
    Object.keys(next.checkedItems || {}).forEach(function (key) {
      if (key.slice(-suffix.length) === suffix) delete next.checkedItems[key];
    });
    return { ok: true, state: PackingRules.sanitize(next) };
  }

  /**
   * 團體均分。options.enabled 為 false 時人數回到 1。
   * 開啟時用 options.people；沒給人數就沿用原本人數，不足 2 則用 2。
   */
  function setGroupShare(state, mainId, options) {
    const enabled = !!(options && options.enabled);
    const next = clone(state);
    const main = findMain(next, mainId);
    if (!main) return { ok: false, message: '找不到這個大項。', state: state };
    if (!enabled) {
      main.isGroupGear = false;
      main.groupPeopleCount = 1;
      return { ok: true, state: PackingRules.sanitize(next) };
    }
    const fallback = main.groupPeopleCount >= 2 ? main.groupPeopleCount : 2;
    const rawPeople = options && options.people != null && options.people !== '' ? options.people : fallback;
    const check = PackingRules.normalizeGroupPeople(rawPeople);
    if (!check.ok) return { ok: false, message: check.message, state: state };
    main.isGroupGear = true;
    main.groupPeopleCount = check.value;
    return { ok: true, state: PackingRules.sanitize(next) };
  }

  function checkKey(tripId, subId, repoId) {
    return String(tripId) + '|' + String(subId) + '|' + String(repoId);
  }

  /** 清點勾選。checked 為 true 時記下這條，否則移除。 */
  function setChecked(state, key, checked) {
    const next = clone(state);
    if (!next.checkedItems || typeof next.checkedItems !== 'object') next.checkedItems = {};
    if (checked) next.checkedItems[String(key)] = true;
    else delete next.checkedItems[String(key)];
    return { ok: true, state: PackingRules.sanitize(next) };
  }

  function usedGearIds(packingList) {
    const ids = [];
    (packingList || []).forEach(function (main) {
      (main.subCategories || []).forEach(function (sub) {
        (sub.items || []).forEach(function (item) {
          if (item && item.repoId) ids.push(String(item.repoId));
        });
      });
    });
    return ids;
  }

  /** 只打包目前行程，以及這份清單用到的裝備、性質、清點勾選。 */
  function exportCurrentTrip(state) {
    const data = PackingRules.sanitize(clone(state));
    const trip = currentTrip(data);
    if (!trip) return { ok: false, message: '找不到目前行程。' };
    const ids = new Set(usedGearIds(trip.packingList));
    const gear = data.gearRepository.filter(function (item) { return ids.has(item.id); });
    const usedProps = new Set();
    gear.forEach(function (item) {
      (item.props || []).forEach(function (name) { usedProps.add(name); });
    });
    const prefix = data.currentTripId + '|';
    const checked = {};
    Object.keys(data.checkedItems || {}).forEach(function (key) {
      if (data.checkedItems[key] && key.indexOf(prefix) === 0) checked[key] = true;
    });
    const payload = {
      format: 'lighterpack-trip-v1',
      trip: {
        id: data.currentTripId,
        title: trip.title,
        packingList: trip.packingList
      },
      gearRepository: gear,
      properties: data.properties.filter(function (name) { return usedProps.has(name); }),
      checkedItems: checked
    };
    const safeName = String(trip.title || '未命名清單').replace(/[\\/:*?"<>|]/g, '_');
    return {
      ok: true,
      filename: 'LighterPack_備份_' + safeName + '.json',
      text: JSON.stringify(payload, null, 2),
      payload: payload
    };
  }

  function rewritePackingList(packingList, newId) {
    const subMap = {};
    const list = (packingList || []).map(function (main) {
      return {
        id: newId('m_'),
        name: main.name,
        isGroupGear: !!main.isGroupGear,
        groupPeopleCount: main.groupPeopleCount,
        subCategories: (main.subCategories || []).map(function (sub) {
          const subId = newId('s_');
          subMap[sub.id] = subId;
          return {
            id: subId,
            name: sub.name,
            items: (sub.items || []).map(function (item) {
              return { repoId: item.repoId, count: item.count, note: item.note || '' };
            })
          };
        })
      };
    });
    return { list: list, subMap: subMap };
  }

  function remapChecks(checked, oldTripId, newTripId, subMap) {
    const out = {};
    const prefix = String(oldTripId) + '|';
    Object.keys(checked || {}).forEach(function (key) {
      if (!checked[key] || key.indexOf(prefix) !== 0) return;
      const rest = key.slice(prefix.length);
      const bar = rest.indexOf('|');
      if (bar < 0) return;
      const newSub = subMap[rest.slice(0, bar)];
      if (!newSub) return;
      out[String(newTripId) + '|' + newSub + '|' + rest.slice(bar + 1)] = true;
    });
    return out;
  }

  function mergeProperties(local, incoming) {
    return PackingRules.sanitize({
      properties: (local || []).concat(incoming || []),
      trips: { t: { title: 'x', packingList: [] } },
      currentTripId: 't',
      gearRepository: []
    }).properties;
  }

  function mergeGear(localList, incoming) {
    const next = (localList || []).map(function (gear) { return gear; });
    const ids = new Set(next.map(function (gear) { return gear.id; }));
    (incoming || []).forEach(function (gear) {
      if (!gear || !gear.id || ids.has(String(gear.id))) return;
      ids.add(String(gear.id));
      next.push({
        id: String(gear.id),
        name: gear.name,
        weight: gear.weight,
        props: gear.props || [],
        lastSelectedTarget: ''
      });
    });
    return next;
  }

  function takeTrip(source, tripId, newId, checks) {
    const trip = source.trips[tripId];
    const freshId = newId('t_');
    const rewritten = rewritePackingList(trip.packingList, newId);
    return {
      id: freshId,
      trip: { title: trip.title, packingList: rewritten.list },
      checks: remapChecks(checks, tripId, freshId, rewritten.subMap)
    };
  }

  /**
   * 把一份清單快照或舊版整包備份合併進現有狀態。
   * 不刪除原本的行程與倉庫。倉庫裡已有的裝備編號沿用原本那筆。
   * newId(prefix) 由呼叫端提供。
   */
  function importSnapshot(currentState, parsed, newId) {
    if (typeof newId !== 'function') return { ok: false, message: '無法產生新的行程編號。' };
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, message: '檔案損毀或非合法的 JSON 格式。' };
    }

    const base = PackingRules.sanitize(clone(currentState));
    let incoming = null;
    let tripIds = [];
    let focusId = '';

    if (parsed.format === 'lighterpack-trip-v1' && parsed.trip && Array.isArray(parsed.gearRepository)) {
      const tripId = String(parsed.trip.id || 'import');
      const draft = {
        currentTripId: tripId,
        properties: parsed.properties || [],
        collapsedSubs: {},
        checkedItems: parsed.checkedItems || {},
        gearRepository: parsed.gearRepository,
        trips: {}
      };
      draft.trips[tripId] = {
        title: parsed.trip.title,
        packingList: Array.isArray(parsed.trip.packingList) ? parsed.trip.packingList : []
      };
      incoming = PackingRules.sanitize(draft);
      tripIds = [tripId];
      focusId = tripId;
    } else if (parsed.currentTripId && parsed.trips && Array.isArray(parsed.gearRepository)) {
      incoming = PackingRules.validateImport(parsed).value;
      tripIds = Object.keys(incoming.trips);
      focusId = incoming.currentTripId;
    } else {
      return { ok: false, message: '這份檔案沒有行程清單或裝備倉庫，無法合併。' };
    }

    base.properties = mergeProperties(base.properties, incoming.properties);
    base.gearRepository = mergeGear(base.gearRepository, incoming.gearRepository);
    if (!base.checkedItems) base.checkedItems = {};

    let nextCurrent = base.currentTripId;
    tripIds.forEach(function (tripId) {
      const taken = takeTrip(incoming, tripId, newId, incoming.checkedItems);
      base.trips[taken.id] = taken.trip;
      Object.keys(taken.checks).forEach(function (key) { base.checkedItems[key] = true; });
      if (tripId === focusId) nextCurrent = taken.id;
    });
    base.currentTripId = nextCurrent;

    return {
      ok: true,
      message: '已合併這份清單，原本的行程和倉庫都保留。',
      state: PackingRules.sanitize(base)
    };
  }

  return {
    filterGear: filterGear,
    addGearToList: addGearToList,
    deleteGear: deleteGear,
    setGroupShare: setGroupShare,
    checkKey: checkKey,
    setChecked: setChecked,
    exportCurrentTrip: exportCurrentTrip,
    importSnapshot: importSnapshot
  };
})();
