/**
 * 副程式6：連結 Firebase 區
 * 先留介面，不讀寫雲端。R16：目前只使用瀏覽器本地儲存。
 * 以後若要接上，讀寫前後都要經過 PackingRules.sanitize，不可直接改畫面資料。
 */
window.FirebaseLink = (function () {
  return {
    enabled: false,
    connect: function () {
      return { ok: false, message: 'Firebase 連結尚未實作。' };
    },
    save: function () {
      return { ok: false, message: 'Firebase 連結尚未實作。' };
    },
    load: function () {
      return { ok: false, message: 'Firebase 連結尚未實作。' };
    }
  };
})();
