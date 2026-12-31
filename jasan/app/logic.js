// 유언이후: 순수 로직 (브라우저 전역 + Node require 듀얼 동작)

// 안심상속을 신청하면 계좌의 자동이체가 제한될 수 있어, 안심상속 조회를 권하는 refund, inherit보다 stop을 앞에 둔다
const ACTION_PRIORITY = { stop: 0, refund: 1, inherit: 2, cancel: 3 };

// selections: { [categoryId]: { items: string[], others: string[] } }
// → 액션 우선순위로 정렬된 카테고리 그룹 배열
function buildTaskList(selections, categories) {
  const groups = [];
  for (const cat of categories) {
    const sel = selections && selections[cat.id];
    if (!sel) continue;
    const names = [...new Set([...(sel.items || []), ...(sel.others || [])].filter(Boolean))];
    if (names.length === 0) continue;
    groups.push({
      action: cat.action,
      actionLabel: cat.actionLabel,
      priority: ACTION_PRIORITY[cat.action],
      categoryId: cat.id,
      categoryLabel: cat.label,
      guide: cat.guide,
      entries: names.map((name) => ({ name }))
    });
  }
  groups.sort((a, b) => a.priority - b.priority);
  return groups;
}

function serializeSelections(selections) {
  return JSON.stringify(selections || {});
}

function isNameList(list) {
  return Array.isArray(list) && list.every((name) => typeof name === "string");
}

// 저장값의 모양이 하나라도 어긋나면 모두 버리고 처음 상태로 시작한다.
function deserializeSelections(str) {
  if (!str) return {};
  try {
    const obj = JSON.parse(str);
    if (obj && typeof obj === "object" && !Array.isArray(obj) &&
      Object.values(obj).every((sel) => sel && isNameList(sel.items) && isNameList(sel.others))) return obj;
    return {};
  } catch (e) {
    return {};
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { ACTION_PRIORITY, buildTaskList, serializeSelections, deserializeSelections };
}
