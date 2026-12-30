(function () {
  var E = window.AedoEngine;
  var TASKS = window.AEDO_TASKS;

  var intakeSection = document.getElementById('intake-section');
  var resultSection = document.getElementById('result-section');
  var form = document.getElementById('intake-form');
  var timelineEl = document.getElementById('timeline');
  var progressEl = document.getElementById('progress-text');

  var state = { situation: null, completed: new Set() };
  var items = [];

  var STORAGE_KEY = 'aedo:case:v1';

  function storageAvailable() {
    try {
      var k = '__aedo_test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  }
  var canStore = storageAvailable();
  if (!canStore) document.getElementById('storage-warning').hidden = false;

  function save() {
    if (!canStore || !state.situation) return;
    var data = { situation: state.situation, completed: Array.from(state.completed) };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function isIdList(list) {
    return Array.isArray(list) && list.every(function (id) { return typeof id === 'string'; });
  }

  function load() {
    if (!canStore) return null;
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      // 저장값의 모양이 어긋나면 모두 버리고 처음 상태로 시작한다
      if (!data || !data.situation || !isIdList(data.completed)) return null;
      return data;
    } catch (e) { return null; }
  }

  function clearSaved() {
    if (canStore) window.localStorage.removeItem(STORAGE_KEY);
  }

  function readSituation() {
    return {
      deathDate: document.getElementById('death-date').value,
      hasDebt: document.getElementById('has-debt').checked,
      hasCar: document.getElementById('has-car').checked,
      housing: document.getElementById('housing').value,
      isBusiness: document.getElementById('is-business').checked
    };
  }

  function ddayBadge(item) {
    if (item.dday == null) return { cls: 'none', text: '수시' };
    if (item.dday < 0) return { cls: 'overdue', text: 'D+' + Math.abs(item.dday) + ' 지남' };
    if (item.dday === 0) return { cls: 'overdue', text: 'D-DAY' };
    return { cls: '', text: 'D-' + item.dday };
  }

  // NOTE: cardHtml builds innerHTML by string concatenation. All interpolated fields
  // (item.*, situation.*) must be trusted/static data. Do NOT pass user free-text here.
  function cardHtml(item, done, situation) {
    var b = ddayBadge(item);
    var docs = item.documents.length ? '<p class="t-meta"><strong>서류</strong> · ' + item.documents.join(', ') + '</p>' : '';
    var debtNote = (item.id === 'renounce' && situation.hasDebt)
      ? '<p class="t-debt-note">빚이 있을 수 있다고 하셨습니다. 이 기한 안에 상속포기나 한정승인을 신고하지 않으면 빚도 함께 물려받을 수 있습니다.</p>' : '';
    var caution = item.caution ? '<p class="t-debt-note"><strong>주의</strong> · ' + item.caution + '</p>' : '';
    var knowingNote = item.deadlineFromKnowing
      ? '<p class="t-deadline">사망일에 바로 안 것으로 보고 계산했습니다.' +
        (item.overdue ? ' 더 늦게 알았다면 아직 기한이 남았을 수 있으니 관할 기관에 확인하세요.' : '') + '</p>' : '';
    return '' +
      '<div class="t-top">' +
        '<span class="dday ' + b.cls + '">' + b.text + '</span>' +
        '<h3 class="t-title">' + item.title + '</h3>' +
      '</div>' +
      '<p class="t-deadline">' + item.deadlineLabel + '</p>' +
      knowingNote +
      '<p class="t-meta">' + item.what + '</p>' +
      debtNote +
      caution +
      '<p class="t-meta"><strong>어디서</strong> · ' + item.where + '</p>' +
      docs +
      '<p class="t-source"><a href="' + item.source.url + '" target="_blank" rel="noopener">출처: ' + item.source.label + ' ↗</a></p>' +
      '<label class="donebox"><input type="checkbox" class="done-toggle" data-id="' + item.id + '"' + (done ? ' checked' : '') + ' /> 완료</label>';
  }

  function renderTimeline(situation, completedSet) {
    var today = new Date();
    items = E.buildTimeline(situation, TASKS, today);
    timelineEl.innerHTML = '';
    items.forEach(function (item) {
      var done = completedSet.has(item.id);
      var li = document.createElement('li');
      li.className = 't-card' + (item.severity === 'high' ? ' high' : '') + (done ? ' done' : '');
      li.innerHTML = cardHtml(item, done, situation);
      timelineEl.appendChild(li);
    });
    showProgress(completedSet);
    intakeSection.hidden = true;
    resultSection.hidden = false;
  }

  function showProgress(completedSet) {
    var doneCount = items.filter(function (i) { return completedSet.has(i.id); }).length;
    progressEl.textContent = doneCount + ' / ' + items.length + ' 완료';
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var situation = readSituation();
    var error = E.deathDateError(situation.deathDate, new Date());
    if (error) {
      alert(error);
      return;
    }
    state.situation = situation;
    renderTimeline(situation, state.completed);
    save();
    // 누른 단추가 숨으면 초점이 사라지므로 새로 나온 화면으로 옮긴다
    document.getElementById('result-title').focus();
  });

  timelineEl.addEventListener('change', function (e) {
    var cb = e.target;
    if (!cb.classList.contains('done-toggle')) return;
    var id = cb.getAttribute('data-id');
    if (cb.checked) state.completed.add(id); else state.completed.delete(id);
    save();
    // 목록을 다시 그리면 체크상자의 초점이 사라지므로 바뀐 카드만 고친다
    cb.closest('.t-card').classList.toggle('done', cb.checked);
    showProgress(state.completed);
  });

  function showIntake() {
    resultSection.hidden = true;
    intakeSection.hidden = false;
    form.focus();
  }

  document.getElementById('edit-btn').addEventListener('click', showIntake);

  document.getElementById('reset-btn').addEventListener('click', function () {
    if (!confirm('입력과 진행상황을 모두 지우고 처음부터 시작할까요?')) return;
    state.situation = null;
    state.completed = new Set();
    clearSaved();
    form.reset();
    showIntake();
  });

  window.AedoApp = { readSituation: readSituation, renderTimeline: renderTimeline, state: state };

  var restored = load();
  if (restored) {
    // 복원된 날짜가 유효하지 않으면(손상·조작된 localStorage) 폼을 그대로 노출
    if (!E.deathDateError(restored.situation.deathDate, new Date())) {
      state.situation = restored.situation;
      state.completed = new Set(restored.completed);
      // 폼 값도 복원해 '입력 수정' 시 이전 값이 보이도록
      document.getElementById('death-date').value = restored.situation.deathDate || '';
      document.getElementById('has-debt').checked = !!restored.situation.hasDebt;
      document.getElementById('has-car').checked = !!restored.situation.hasCar;
      document.getElementById('housing').value = restored.situation.housing === 'own' ? 'own' : 'none';
      document.getElementById('is-business').checked = !!restored.situation.isBusiness;
      renderTimeline(state.situation, state.completed);
    }
  }
})();
