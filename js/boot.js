/**
 * 啟動：讀取本地資料，並依目前模式重畫各區。
 * Firebase 不在這裡呼叫。
 */
function toggleBookmarkSection(panelId) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  panel.classList.toggle('bookmark-collapsed');
  const button = panel.querySelector('.toggle-btn-text');
  if (button) {
    button.textContent = panel.classList.contains('bookmark-collapsed') ? '▧ 展開面板' : '▤ 收折面板';
  }
}

function renderAll() {
  TripList.renderSelect();
  TripList.renderHeader();
  GearWarehouse.renderPropertyList();
  GearWarehouse.renderNewGearChecks();
  GearPicker.renderFilter();
  GearPicker.renderPool();
  if (ChecklistIO.isOn()) ChecklistIO.renderChecklist();
  else TripList.renderList();
  WeightChart.render();
}

window.onload = function () {
  PackingState.load();
  renderAll();
};
