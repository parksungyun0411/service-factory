// 유언이후 앱: DOM 글루. data.js/logic.js의 전역을 소비.
(function () {
  if (typeof CATEGORIES === "undefined") return;

  const SEL_KEY = "jasan_v1_sel";
  const DONE_KEY = "jasan_v1_done";

  const storageOK = (function () {
    try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); return true; }
    catch (e) { return false; }
  })();

  function loadSel() { return storageOK ? deserializeSelections(localStorage.getItem(SEL_KEY)) : {}; }
  function saveSel() { if (storageOK) localStorage.setItem(SEL_KEY, serializeSelections(selections)); }
  function loadDone() {
    if (!storageOK) return new Set();
    try { return new Set(JSON.parse(localStorage.getItem(DONE_KEY) || "[]")); }
    catch (e) { return new Set(); }
  }
  function saveDone() { if (storageOK) localStorage.setItem(DONE_KEY, JSON.stringify([...done])); }

  let selections = loadSel();
  let done = loadDone();
  let total = 0;

  const step1 = document.getElementById("step1");
  const step2 = document.getElementById("step2");
  const catList = document.getElementById("cat-list");
  const taskList = document.getElementById("task-list");
  const progress = document.getElementById("progress");

  if (!storageOK) document.getElementById("storage-note").style.display = "block";

  function ensure(catId) {
    if (!selections[catId]) selections[catId] = { items: [], others: [] };
    return selections[catId];
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  function entryKey(catId, name) { return catId + "::" + name; }

  function hasAnySelection() {
    return CATEGORIES.some((c) => {
      const s = selections[c.id];
      return s && ((s.items && s.items.length) || (s.others && s.others.length));
    });
  }

  // ----- STEP 1 -----
  function renderStep1() {
    catList.innerHTML = "";
    CATEGORIES.forEach((cat) => {
      const sel = selections[cat.id] || { items: [], others: [] };
      const checks = cat.items.map((name) => {
        const checked = (sel.items || []).includes(name) ? "checked" : "";
        return `<label class="chk"><input type="checkbox" data-cat="${cat.id}" value="${escapeHtml(name)}" ${checked}/> ${escapeHtml(name)}</label>`;
      }).join("");
      const otherVal = escapeHtml((sel.others || []).join(", "));
      const block = document.createElement("div");
      block.className = "cat-block";
      block.innerHTML =
        `<h3>${escapeHtml(cat.label)} <span class="badge-action ${cat.action}">${escapeHtml(cat.actionLabel)}</span></h3>` +
        `<div class="chk-grid">${checks}</div>` +
        (cat.allowOther
          ? `<input class="other-input" data-cat="${cat.id}" aria-label="${escapeHtml(cat.label)} 기타" placeholder="기타 (쉼표로 구분. 예: 새마을금고, OO저축은행)" value="${otherVal}"/>`
          : "");
      catList.appendChild(block);
    });
  }

  catList.addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches('input[type="checkbox"][data-cat]')) {
      const s = ensure(t.dataset.cat);
      if (t.checked) { if (!s.items.includes(t.value)) s.items.push(t.value); }
      else { s.items = s.items.filter((x) => x !== t.value); }
      saveSel();
    }
  });
  catList.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches(".other-input")) {
      const s = ensure(t.dataset.cat);
      s.others = t.value.split(",").map((x) => x.trim()).filter(Boolean);
      saveSel();
    }
  });

  // ----- STEP 2 -----
  function renderStep2() {
    const groups = buildTaskList(selections, CATEGORIES);
    const validKeys = new Set();
    groups.forEach((g) => g.entries.forEach((e) => validKeys.add(entryKey(g.categoryId, e.name))));
    let pruned = false;
    done.forEach((k) => { if (!validKeys.has(k)) { done.delete(k); pruned = true; } });
    if (pruned) saveDone();
    taskList.innerHTML = "";
    total = 0;
    groups.forEach((g) => {
      const cards = g.entries.map((entry) => {
        const key = entryKey(g.categoryId, entry.name);
        const isDone = done.has(key);
        total++;
        return (
          `<div class="task-card ${isDone ? "done" : ""}">` +
            `<input type="checkbox" class="done-chk" data-key="${escapeHtml(key)}" aria-label="${escapeHtml(entry.name)} 완료" ${isDone ? "checked" : ""}/>` +
            `<details><summary><span class="task-name">${escapeHtml(entry.name)}</span></summary>` +
            `<div class="guide">` +
              `<p class="g-summary">${escapeHtml(g.guide.summary)}</p>` +
              `<div class="g-row"><strong>필요 서류</strong><ul>${g.guide.documents.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul></div>` +
              `<div class="g-row"><strong>처리법</strong><p>${escapeHtml(g.guide.how)}</p></div>` +
              `<div class="g-row caution"><strong>주의</strong><p>${escapeHtml(g.guide.caution)}</p></div>` +
              `<div class="g-row"><strong>연락처</strong><p>${escapeHtml(g.guide.contact)}</p></div>` +
            `</div></details>` +
          `</div>`
        );
      }).join("");
      const section = document.createElement("section");
      section.className = "task-group";
      section.innerHTML = `<h2 class="group-title ${g.action}">${escapeHtml(g.actionLabel)} · ${escapeHtml(g.categoryLabel)}</h2>${cards}`;
      taskList.appendChild(section);
    });
    showProgress();
  }

  function showProgress() {
    progress.textContent = total ? `${done.size} / ${total} 완료` : "선택한 항목이 없습니다";
  }

  taskList.addEventListener("change", (e) => {
    if (e.target.matches(".done-chk")) {
      const key = e.target.dataset.key;
      if (e.target.checked) done.add(key); else done.delete(key);
      saveDone();
      // 목록을 다시 그리면 초점이 사라지고 펼친 설명이 접히므로 바뀐 항목만 고친다
      e.target.closest(".task-card").classList.toggle("done", e.target.checked);
      showProgress();
    }
  });

  // ----- 네비게이션 -----
  function show(step) {
    step1.style.display = step === 1 ? "block" : "none";
    step2.style.display = step === 2 ? "block" : "none";
  }
  // 누른 단추가 숨으면 초점이 사라지므로 새로 나온 화면의 제목으로 옮긴다
  function moveTo(step) {
    show(step);
    (step === 1 ? step1 : step2).scrollIntoView();
    document.getElementById(`step${step}-title`).focus({ preventScroll: true });
  }

  document.getElementById("to-step2").addEventListener("click", () => {
    if (!hasAnySelection()) { alert("자산을 하나 이상 선택하세요."); return; }
    renderStep2();
    moveTo(2);
  });
  document.getElementById("to-step1").addEventListener("click", () => moveTo(1));
  document.getElementById("clear-btn").addEventListener("click", () => {
    if (!confirm("선택과 진행 상황을 모두 삭제할까요? 되돌릴 수 없습니다.")) return;
    selections = {}; done = new Set();
    if (storageOK) { localStorage.removeItem(SEL_KEY); localStorage.removeItem(DONE_KEY); }
    renderStep1();
    moveTo(1);
  });
  document.getElementById("print-btn").addEventListener("click", () => window.print());
  // 브라우저 메뉴로 인쇄할 때도 접어 둔 설명을 펼친다
  window.addEventListener("beforeprint", () => {
    taskList.querySelectorAll(".task-card details").forEach((d) => (d.open = true));
  });

  // ----- init -----
  renderStep1();
  if (hasAnySelection()) { renderStep2(); show(2); }
  else show(1);
})();
