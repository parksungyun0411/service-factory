// Node 에는 cloudflare:workers 가 없어 vitest.config.js 가 이 파일로 바꿔 끼운다
export class DurableObject {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
}
