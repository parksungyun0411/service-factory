// Durable Object 저장소 흉내. 실제 저장소처럼 값을 복사해 주고받는다.
export function fakeStorage() {
  const store = new Map();
  return {
    alarmAt: null,
    kv: {
      get: (key) => structuredClone(store.get(key)),
      put: (key, value) => { store.set(key, structuredClone(value)); },
    },
    async setAlarm(at) { this.alarmAt = at; },
    async deleteAll() { store.clear(); },
  };
}
