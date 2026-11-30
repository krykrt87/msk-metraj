import { afterEach, describe, expect, it } from 'vitest';
import { addStone } from './facade-items';
import { model3d } from './model3d';

afterEach(() => model3d.clear());

describe('addStone', () => {
  it('20 mm taş, 600 mm arayla dikme, 600 mm arayla konsol ve 80 mm yalıtım üretir', () => {
    // 1,30 m yüzey, dış normal −y; 0 → 2 m yükseklik
    addStone({ items: ['C.10'], label: 'taş' }, { x: 0, y: 0 }, { x: 1300, y: 0 }, { x: 0, y: -1 }, 0, 2, 'deneme');
    const [stone, ins, prof, br] = model3d.find(() => true);
    const ys = (l: { y: number }[]) => [Math.min(...l.map((p) => p.y)), Math.max(...l.map((p) => p.y))];
    expect(ys(stone.loops![0])).toEqual([0, 20]); // dış yüzden 20 mm içeri
    expect(ys(ins.loops![0])).toEqual([110, 190]); // 80 mm, duvar yüzüne dayalı
    expect(prof.loops!.map((l) => (Math.min(...l.map((p) => p.x)) + Math.max(...l.map((p) => p.x))) / 2)).toEqual([50, 650, 1250]);
    // konsol: 3 dikme × kot 0,14 / 0,74 / 1,34 (1,94 + 0,075 > 2) = 9 kutu, kutu başına 6 yüz
    expect(br.faces).toHaveLength(9 * 6);
    expect(br.label).toContain('9 adet');
  });
});
