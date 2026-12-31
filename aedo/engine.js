(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AedoEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var DAY_MS = 24 * 60 * 60 * 1000;

  function parseDate(str) {
    var p = String(str).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function atMidnight(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function daysBetween(a, b) {
    return Math.round((atMidnight(b).getTime() - atMidnight(a).getTime()) / DAY_MS);
  }

  function lastDayOfMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
  }

  // start 는 첫날을 정하는 방법이다.
  //   nextDay: 다음 날부터 센다(민법 제157조 초일 불산입)
  //   sameDay: 그날을 첫날로 넣어 센다(가족관계등록법 제37조)
  //   monthEnd: 사망일이 속한 달의 말일부터 세므로 다음 달 1일이 첫날이다
  // 마지막 날은 N개월 뒤 달에서 첫날과 같은 날의 전날이고, 같은 날이 없으면 그 달 말일이다(민법 제160조).
  // 제161조(말일이 토요일·공휴일이면 다음 날 만료)는 반영하지 않아 실제 기한보다 이를 수 있다.
  function deadlineDate(deathDate, months, start) {
    var y = deathDate.getFullYear(), m = deathDate.getMonth(), d = deathDate.getDate();
    var first = start === 'monthEnd' ? new Date(y, m + 1, 1) : new Date(y, m, start === 'sameDay' ? d : d + 1);
    var last = lastDayOfMonth(first.getFullYear(), first.getMonth() + months);
    var day = first.getDate() > last ? last : first.getDate() - 1;
    return new Date(first.getFullYear(), first.getMonth() + months, day);
  }

  function ddayFrom(today, deadline) {
    return daysBetween(today, deadline);
  }

  function isValidDate(d) {
    return d instanceof Date && !isNaN(d.getTime());
  }

  // 화면에서 받는 사망일은 민법 시행일(1960-01-01)부터 오늘까지다. 문제가 없으면 빈 문자열을 돌려준다.
  function deathDateError(str, today) {
    var death = parseDate(str);
    if (!isValidDate(death)) return '날짜 형식을 확인해 주세요.';
    if (String(str) < '1960-01-01') return '1960년 1월 1일 이후의 사망일만 계산할 수 있습니다. 날짜를 확인해 주세요.';
    if (daysBetween(death, today) < 0) return '사망일이 미래로 설정되어 있습니다. 날짜를 확인해 주세요.';
    return '';
  }

  function compareItems(a, b) {
    var ad = a.dday == null ? Infinity : a.dday;
    var bd = b.dday == null ? Infinity : b.dday;
    if (ad !== bd) return ad - bd;
    var as = a.severity === 'high' ? 0 : 1;
    var bs = b.severity === 'high' ? 0 : 1;
    return as - bs;
  }

  function buildTimeline(situation, tasks, today) {
    var deathDate = parseDate(situation.deathDate);
    var items = tasks
      .filter(function (t) { return t.appliesIf(situation); })
      .map(function (t) {
        var dd = t.deadlineMonths == null
          ? null
          : ddayFrom(today, deadlineDate(deathDate, t.deadlineMonths, t.deadlineStart));
        return {
          id: t.id, title: t.title, what: t.what, where: t.where,
          documents: t.documents, source: t.source, severity: t.severity,
          deadlineLabel: t.deadlineLabel, deadlineMonths: t.deadlineMonths,
          deadlineFromKnowing: t.deadlineFromKnowing, caution: t.caution,
          dday: dd, overdue: dd != null && dd < 0
        };
      })
      .sort(compareItems);
    // 기한과 상관없이 다른 일보다 먼저 해야 하는 일(before)은 그 일 바로 앞으로 옮긴다
    tasks.forEach(function (t) {
      var from = items.findIndex(function (i) { return i.id === t.id; });
      var to = items.findIndex(function (i) { return i.id === t.before; });
      if (to !== -1 && from > to) items.splice(to, 0, items.splice(from, 1)[0]);
    });
    return items;
  }

  return { parseDate: parseDate, isValidDate: isValidDate, deathDateError: deathDateError, daysBetween: daysBetween, deadlineDate: deadlineDate, ddayFrom: ddayFrom, compareItems: compareItems, buildTimeline: buildTimeline };
});
