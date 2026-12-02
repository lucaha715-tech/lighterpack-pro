/**
 * 副程式4：大項重量占比統計
 * 計算原始重量、個人分攤重量、總重，並畫出占比長條圖。
 * 分攤公式只用限制規則的 R8，清單上的重量徽章也讀這裡，避免兩邊數字不同。
 */
window.WeightChart = (function () {
  function rawSub(sub) {
    if (!sub || !sub.items) return 0;
    return sub.items.reduce(function (sum, item) {
      const gear = GearWarehouse.find(item.repoId);
      return sum + (gear ? gear.weight * item.count : 0);
    }, 0);
  }

  function rawMain(main) {
    if (!main || !main.subCategories) return 0;
    return main.subCategories.reduce(function (sum, sub) { return sum + rawSub(sub); }, 0);
  }

  function personalMain(main) {
    return PackingRules.shareWeight(rawMain(main), main);
  }

  function personalSub(main, sub) {
    return PackingRules.shareWeight(rawSub(sub), main);
  }

  function total() {
    const raw = TripList.currentList().reduce(function (sum, main) { return sum + personalMain(main); }, 0);
    return Number(raw.toFixed(2));
  }

  function format(value, digits) {
    return Number((Number(value) || 0).toFixed(digits));
  }

  function render() {
    const chart = document.getElementById('weightBarChart');
    const label = document.getElementById('totalWeightLabel');
    if (!chart) return;

    const totalWeight = total();
    if (label) label.textContent = String(totalWeight);
    chart.innerHTML = '';

    const list = TripList.currentList();
    if (totalWeight === 0 || list.length === 0) {
      chart.innerHTML = '<div style="width:100%; text-align:center; line-height:32px; color:#5d4037; font-size:12px;">尚無重量數據。</div>';
      return;
    }

    const esc = PackingRules.escapeHtml;
    list.forEach(function (main, index) {
      const shared = personalMain(main);
      if (shared === 0) return;
      const percentage = (shared / totalWeight) * 100;
      const segment = document.createElement('div');
      segment.className = 'bar-segment';
      segment.style.width = percentage + '%';
      segment.style.backgroundColor = TripList.color(index);

      const details = main.subCategories.map(function (sub) {
        return '<div>• ' + esc(sub.name) + ': <b>' + format(personalSub(main, sub), 1) + 'g</b></div>';
      }).join('');
      const groupMark = main.isGroupGear ? ' (👥團體分攤)' : '';

      segment.innerHTML =
        '<div class="tooltip"><div style="border-bottom:1px solid #efebe4; margin-bottom:6px; padding-bottom:4px;"><b>📁 ' +
        esc(main.name) + groupMark + ' : ' + format(shared, 1) + 'g</b> (' + percentage.toFixed(1) + '%)</div>' +
        details + '</div>';
      chart.appendChild(segment);
    });
  }

  return {
    rawSub: rawSub,
    rawMain: rawMain,
    personalMain: personalMain,
    personalSub: personalSub,
    total: total,
    format: format,
    render: render
  };
})();
