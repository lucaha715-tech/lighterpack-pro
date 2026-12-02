/**
 * 性質新增與刪除。目錄本身放在裝備倉庫。
 * 兩個函式都只看參數、回傳結果，不讀畫面、不存檔。
 */
window.PropertyFns = (function () {
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /** 回傳 { ok, message? } 或 { ok:true, value, properties }。properties 是新的陣列。 */
  function add(properties, name) {
    const check = PackingRules.checkPropertyName(name, properties);
    if (!check.ok) return { ok: false, message: check.message };
    return {
      ok: true,
      value: check.value,
      properties: (Array.isArray(properties) ? properties : []).concat([check.value])
    };
  }

  /** 刪除性質，並從每件裝備拿掉這個標籤。回傳 { ok, state }。 */
  function remove(state, name) {
    const next = clone(state);
    PackingRules.removeProperty(next, name);
    return { ok: true, state: PackingRules.sanitize(next) };
  }

  return {
    add: add,
    remove: remove
  };
})();
