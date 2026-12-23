// 幽靈對手：用同一套物理與自動駕駛跑出紀錄。每 1/12 秒記 10 個整數：位置×10、前方×100、上方×100、主線里程
import { Game, Autopilot, buildLevel } from './game.js';
export const RD = 1 / 12, newRec = () => ({ n: 0, T: 0, a: [] });
export const record = (r, g) => { while (r.n * RD <= g.time) { r.a.push(...g.pos.map(q => Math.round(q * 10)), ...g.fwd.map(q => Math.round(q * 100)), ...g.up.map(q => Math.round(q * 100)), Math.round(g.mainS)); r.n++; } r.T = g.time; };
// 由慢到快；玩家贏過一位才換下一位
export const RIVALS = [
  { name: "순항기", c: [1.25, .62, .12], f: a => { a.boost = a.trickEdge = false; return a; } },
  { name: "배달부", c: [.55, 1.2, .3], f: (a, g) => { a.trickEdge = false; a.boost &&= g.mainS % 1200 < 240; return a; } },
  { name: "에이스", c: [1.3, .22, .30], f: a => a }];
export function simulate(main, d) { const g = new Game(main, buildLevel(main)), a = new Autopilot(g), r = newRec(); while (g.state !== 'done' && g.time < 200) { g.step(1 / 120, d.f(a.input(1 / 120), g)); g.ev.length = 0; if (g.state === 'run') record(r, g); } return { name: d.name, c: d.c, n: r.n, a: r.a, T: g.time }; }
