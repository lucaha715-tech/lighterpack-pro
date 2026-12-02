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

  function piece(name, weight, props, note) {
    return { name: name, weight: weight, props: props || [], note: note || '' };
  }

  function block(name, items) {
    return { name: name, items: items };
  }

  function section(name, subs) {
    return { name: name, subs: subs };
  }

  function starterOutline(region, kind) {
    const overseas = region === 'overseas';
    if (region !== 'domestic' && region !== 'overseas') return null;
    const papers = overseas
      ? section('證件與金錢', [
          block('證件', [
            piece('護照', 40, ['重要']),
            piece('簽證或入境文件', 5, ['重要']),
            piece('機票', 5, ['重要'])
          ]),
          block('金錢與保險', [
            piece('外幣現金', 30, ['重要']),
            piece('信用卡', 5, ['重要']),
            piece('旅遊保險單', 5, ['重要'])
          ])
        ])
      : section('證件與金錢', [
          block('證件', [
            piece('身分證', 10, ['重要']),
            piece('健保卡', 5, ['重要'])
          ]),
          block('金錢', [
            piece('現金', 20, ['重要']),
            piece('信用卡', 5, ['重要'])
          ])
        ]);
    const power = [
      piece('手機', 180, ['電子']),
      piece('行動電源', 200, ['電子']),
      piece('充電線', 30, ['電子'])
    ];
    if (overseas) power.push(piece('轉換插頭', 80, ['電子']));
    const electronics = section('電子設備', [block('電源', power)]);
    const wash = section('盥洗日用', [
      block('盥洗', [
        piece('牙刷', 20, ['盥洗']),
        piece('牙膏', 50, ['盥洗']),
        piece('毛巾', 150, ['盥洗'])
      ])
    ]);

    if (kind === 'general') {
      return [
        papers,
        section('衣物', [
          block('上衣下著', [piece('換洗衣物', 400, ['保暖']), piece('內衣褲', 150, ['保暖'])]),
          block('外套鞋襪', [piece('薄外套', 300, ['保暖']), piece('舒適鞋', 600, []), piece('襪子', 80, [])])
        ]),
        section('盥洗日用', [
          block('盥洗', [
            piece('牙刷', 20, ['盥洗']),
            piece('牙膏', 50, ['盥洗']),
            piece('毛巾', 150, ['盥洗'])
          ]),
          block('日用', [piece('水壺', 120, []), piece('雨傘', 250, ['雨具']), piece('防曬乳', 80, ['防曬'])])
        ]),
        electronics,
        section('醫藥', [block('藥品', overseas
          ? [piece('個人常備藥', 50, ['醫療']), piece('腸胃藥', 30, ['醫療'])]
          : [piece('個人常備藥', 50, ['醫療'])])])
      ];
    }
    if (kind === 'hike') {
      return [
        papers,
        section('背負與衣著', [
          block('背包', [piece('登山背包', 900, ['包包'])]),
          block('衣物', [
            piece('排汗衣', 150, ['排汗']),
            piece('保暖外套', 400, ['保暖']),
            piece('雨衣', 280, ['雨具']),
            piece('排汗襪', 60, ['排汗']),
            piece('帽子', 50, ['防曬'])
          ]),
          block('鞋', [piece('登山鞋', 800, [])])
        ]),
        section('安全與糧食', [
          block('安全', [piece('頭燈', 80, ['求生']), piece('急救包', 150, ['醫療']), piece('哨子', 10, ['求生'])]),
          block('飲食', [piece('水壺', 120, []), piece('行動糧', 200, [])])
        ]),
        wash,
        electronics
      ];
    }
    if (kind === 'dive') {
      const license = overseas
        ? [piece('護照', 40, ['重要']), piece('潛水證照', 10, ['重要']), piece('機票', 5, ['重要']), piece('潛水保險單', 5, ['重要'])]
        : [piece('身分證', 10, ['重要']), piece('潛水證照', 10, ['重要'])];
      return [
        section('證件', [block('證件', license)]),
        section('潛水裝備', [
          block('個人裝備', [
            piece('面鏡', 180, ['潛水'], '可現場租借，仍先列入以免遺漏'),
            piece('呼吸管', 150, ['潛水'], '可現場租借，仍先列入以免遺漏'),
            piece('蛙鞋', 900, ['潛水'], '可現場租借，仍先列入以免遺漏'),
            piece('防寒衣', 800, ['潛水'], '水溫低時需要，可現場租借')
          ])
        ]),
        section('個人用品', [
          block('海邊日用', [
            piece('防曬乳', 80, ['防曬']),
            piece('拖鞋', 200, []),
            piece('速乾毛巾', 120, ['盥洗']),
            piece('防水袋', 80, [])
          ]),
          wash.subs[0]
        ]),
        electronics
      ];
    }
    if (kind === 'ski') {
      return [
        papers,
        section('雪場衣著', [
          block('雪衣雪褲', [
            piece('雪衣', 800, ['保暖']),
            piece('雪褲', 700, ['保暖']),
            piece('保暖內層', 200, ['保暖'])
          ]),
          block('配件', [
            piece('雪襪', 80, ['保暖']),
            piece('手套', 120, ['保暖']),
            piece('毛帽', 60, ['保暖'])
          ])
        ]),
        section('護具與保養', [
          block('護具', [
            piece('雪鏡', 150, ['滑雪']),
            piece('頭盔', 500, ['滑雪'], '可現場租借，仍先列入以免遺漏')
          ]),
          block('保養', [piece('防曬乳', 80, ['防曬']), piece('暖暖包', 40, ['保暖'])])
        ]),
        wash,
        electronics
      ];
    }
    return null;
  }

  /**
   * 依海內或海外、旅遊類型建立新行程。
   * 同名裝備沿用倉庫現有那筆；沒有的才新增。
   * options: { title, region, kind }。newId(prefix) 由呼叫端提供。
   */
  function createStarterTrip(state, options, newId) {
    const titleCheck = PackingRules.requireText(options && options.title, '行程清單名稱');
    if (!titleCheck.ok) return { ok: false, message: titleCheck.message, state: state };
    if (typeof newId !== 'function') return { ok: false, message: '無法產生新的行程編號。', state: state };
    const outline = starterOutline(options.region, options.kind);
    if (!outline) return { ok: false, message: '請選擇海內或海外，以及旅遊類型。', state: state };

    const next = clone(state);
    if (!Array.isArray(next.gearRepository)) next.gearRepository = [];
    if (!Array.isArray(next.properties)) next.properties = [];
    const byName = {};
    next.gearRepository.forEach(function (gear) {
      byName[String(gear.name).trim()] = gear;
    });

    const packingList = outline.map(function (mainDef) {
      const mainId = newId('m_');
      return {
        id: mainId,
        name: mainDef.name,
        isGroupGear: false,
        groupPeopleCount: 1,
        subCategories: mainDef.subs.map(function (subDef) {
          const subId = newId('s_');
          const target = mainId + '|' + subId;
          return {
            id: subId,
            name: subDef.name,
            items: subDef.items.map(function (gearDef) {
              const name = String(gearDef.name).trim();
              let found = byName[name];
              if (!found) {
                found = {
                  id: newId('g_'),
                  name: name,
                  weight: gearDef.weight,
                  props: gearDef.props.slice(),
                  lastSelectedTarget: target,
                  fromStarter: true
                };
                next.gearRepository.push(found);
                byName[name] = found;
              }
              gearDef.props.forEach(function (prop) {
                if (next.properties.indexOf(prop) < 0) next.properties.push(prop);
              });
              return { repoId: found.id, count: 1, note: gearDef.note };
            })
          };
        })
      };
    });

    const tripId = newId('t_');
    next.trips[tripId] = { title: titleCheck.value, packingList: packingList };
    next.currentTripId = tripId;
    return { ok: true, state: PackingRules.sanitize(next), tripId: tripId };
  }

  /** 刪掉沒有被任何行程引用的範本裝備。使用者原本就有的同名裝備不會被刪。 */
  function dropUnusedStarterGear(state) {
    if (!state || !Array.isArray(state.gearRepository)) return state;
    const used = {};
    Object.keys(state.trips || {}).forEach(function (tripId) {
      const trip = state.trips[tripId];
      (trip && trip.packingList || []).forEach(function (main) {
        (main.subCategories || []).forEach(function (sub) {
          (sub.items || []).forEach(function (item) {
            if (item && item.repoId) used[String(item.repoId)] = true;
          });
        });
      });
    });
    state.gearRepository = state.gearRepository.filter(function (gear) {
      if (!gear || !gear.fromStarter) return true;
      return !!used[String(gear.id)];
    });
    return state;
  }

  return {
    filterGear: filterGear,
    addGearToList: addGearToList,
    deleteGear: deleteGear,
    setGroupShare: setGroupShare,
    checkKey: checkKey,
    setChecked: setChecked,
    exportCurrentTrip: exportCurrentTrip,
    importSnapshot: importSnapshot,
    createStarterTrip: createStarterTrip,
    dropUnusedStarterGear: dropUnusedStarterGear
  };
})();
