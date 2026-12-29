// 유언이후 — 순수 로직 (브라우저 전역 + Node require 듀얼 동작)

const ACTION_PRIORITY = { refund: 0, inherit: 1, cancel: 2, stop: 3 };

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
      icon: cat.icon,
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

function deserializeSelections(str) {
  if (!str) return {};
  try {
    const obj = JSON.parse(str);
    if (obj && typeof obj === "object" && !Array.isArray(obj)) return obj;
    return {};
  } catch (e) {
    return {};
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { ACTION_PRIORITY, buildTaskList, serializeSelections, deserializeSelections };
}
