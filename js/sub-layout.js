/**
 * 裝置布置。
 * layout-desk：960px 以上，雙欄編輯。
 * layout-tablet：760–959px，清單在上、選取在下，新增裝備與性質收進「更多」。
 * layout-phone：759px 以下，底部是清單、加入、清點。
 * matchMedia 只看視窗寬度。data-surface 標記區塊給哪一種畫面。
 */
window.Layout = (function () {
  const deskQuery = window.matchMedia('(min-width: 960px)');
  const tabletQuery = window.matchMedia('(min-width: 760px) and (max-width: 959px)');
  let tab = 'list';
  let moreOpen = false;
  let applying = false;
  let started = false;

  function name() {
    if (deskQuery.matches) return 'desk';
    if (tabletQuery.matches) return 'tablet';
    return 'phone';
  }

  function isPhone() {
    return name() === 'phone';
  }

  function placePanels() {
    const add = document.getElementById('panelAddGear');
    const prop = document.getElementById('panelManageProp');
    const deskHome = document.getElementById('rightMainPanel');
    const moreHome = document.getElementById('moreSheetBody');
    if (!add || !prop || !deskHome || !moreHome) return;
    const home = name() === 'desk' ? deskHome : moreHome;
    if (add.parentElement !== home) home.appendChild(add);
    if (prop.parentElement !== home) home.appendChild(prop);
  }

  function highlight() {
    document.body.dataset.phoneTab = tab;
    document.querySelectorAll('#phoneBar [data-phone-tab]').forEach(function (button) {
      button.classList.toggle('is-active', button.getAttribute('data-phone-tab') === tab);
    });
  }

  function apply() {
    const mode = name();
    document.body.classList.remove('layout-desk', 'layout-tablet', 'layout-phone');
    document.body.classList.add('layout-' + mode);
    placePanels();
    if (mode === 'desk') moreOpen = false;
    document.body.classList.toggle('more-open', moreOpen);
    highlight();
    if (started && window.TripList && window.ChecklistIO) {
      if (ChecklistIO.isOn()) ChecklistIO.renderChecklist();
      else TripList.renderList();
    }
  }

  function setTab(next) {
    tab = next === 'add' || next === 'check' ? next : 'list';
    highlight();
    if (applying || !window.ChecklistIO) return;
    if (tab === 'add') return;
    applying = true;
    ChecklistIO.setOn(tab === 'check');
    applying = false;
  }

  function noteChecklist(on) {
    if (applying) return;
    if (on) tab = 'check';
    else if (tab === 'check') tab = 'list';
    highlight();
  }

  function openMore() {
    if (name() === 'desk') return;
    moreOpen = true;
    document.body.classList.add('more-open');
  }

  function closeMore() {
    moreOpen = false;
    document.body.classList.remove('more-open');
  }

  function toggleMore() {
    if (moreOpen) closeMore();
    else openMore();
  }

  function init() {
    apply();
    if (name() === 'phone') setTab('check');
    started = true;
    deskQuery.addEventListener('change', apply);
    tabletQuery.addEventListener('change', apply);
  }

  init();

  return {
    name: name,
    isPhone: isPhone,
    setTab: setTab,
    noteChecklist: noteChecklist,
    openMore: openMore,
    closeMore: closeMore,
    toggleMore: toggleMore,
    apply: apply
  };
})();
