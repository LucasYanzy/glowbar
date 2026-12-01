import { expect, test } from 'claude-code/testing';
import { blockyBarTiles } from '../hooks/bar-layout';

const base = { label: '5h', width: 80, height: 0.09, fillColor: '#5fae36', ghostColor: '#c9a227', trackColor: '#4b3523' };

test('every Minecraft tile accounts for its own width exactly, for any fill and forecast', () => {
  for (const filled of [0, 1, 10, 25, 39.5, 50, 63, 79.9, 80]) {
    for (const ahead of [0, filled, filled + 5, 80]) {
      const tiles = blockyBarTiles({ ...base, filled, ahead });
      // Group by tile index (the number after the last '-'): each tile's
      // pieces (fill+crust, ghost, track) must sum to that tile's own width,
      // not spill into or overlap a neighbour.
      const byIndex = new Map<string, { left: number; width: number; kind: string }[]>();
      for (const tile of tiles) {
        const index = tile.key.slice(tile.key.lastIndexOf('-') + 1);
        const kind = tile.key.slice(tile.key.indexOf('-') + 1, tile.key.lastIndexOf('-'));
        (byIndex.get(index) ?? byIndex.set(index, []).get(index)!).push({ left: tile.left, width: tile.width, kind });
      }
      const tileCount = Math.max(6, Math.round(base.width / 0.85));
      const cell = base.width / tileCount;
      for (const [index, pieces] of byIndex) {
        const gap = Math.min(0.08, base.height * 0.25);
        const tileWidth = cell - gap;
        const tileLeft = Number(index) * cell;
        // No piece starts before its tile or runs past its tile's own width.
        for (const piece of pieces) {
          expect(piece.left).toBeGreaterThanOrEqual(tileLeft - 1e-9);
          expect(piece.left + piece.width).toBeLessThanOrEqual(tileLeft + tileWidth + 1e-9);
          expect(piece.width).toBeGreaterThan(0);
        }
        // fill+ghost+track (crust overlays fill, so it's excluded) covers the tile exactly.
        const covering = pieces.filter(p => p.kind !== 'crust');
        const covered = covering.reduce((sum, p) => sum + p.width, 0);
        expect(Math.abs(covered - tileWidth)).toBeLessThan(1e-9);
        // A crust, where present, exactly overlays its tile's fill.
        const fill = pieces.find(p => p.kind === 'fill');
        const crust = pieces.find(p => p.kind === 'crust');
        if (crust) {
          expect(fill).toBeTruthy();
          expect(crust.left).toBe(fill!.left);
          expect(crust.width).toBe(fill!.width);
        }
      }
    }
  }
});

test('an empty Minecraft bar has no fill or crust, a full one has no track or ghost', () => {
  const empty = blockyBarTiles({ ...base, filled: 0, ahead: 0 });
  expect(empty.some(t => t.key.includes('-fill-') || t.key.includes('-crust-'))).toBe(false);
  expect(empty.every(t => t.key.includes('-track-'))).toBe(true);

  const full = blockyBarTiles({ ...base, filled: base.width, ahead: 0 });
  expect(full.some(t => t.key.includes('-track-') || t.key.includes('-ghost-'))).toBe(false);
  // Every tile gets a fill and a matching crust.
  const tileCount = Math.max(6, Math.round(base.width / 0.85));
  expect(full.filter(t => t.key.includes('-fill-')).length).toBe(tileCount);
  expect(full.filter(t => t.key.includes('-crust-')).length).toBe(tileCount);
});

test('Minecraft tile keys are unique and colors are real strings', () => {
  const tiles = blockyBarTiles({ ...base, filled: 44, ahead: 60 });
  expect(new Set(tiles.map(t => t.key)).size).toBe(tiles.length);
  for (const tile of tiles) {
    expect(typeof tile.backgroundColor).toBe('string');
    expect(tile.backgroundColor.length).toBeGreaterThan(0);
    expect(Number.isFinite(tile.left)).toBe(true);
    expect(Number.isFinite(tile.width)).toBe(true);
    expect(Number.isFinite(tile.height)).toBe(true);
  }
});

test('a narrower or thicker bar still tiles cleanly', () => {
  for (const [width, height] of [[8, 0.065], [12, 0.13], [50, 0.09], [99, 0.03]] as const) {
    const tiles = blockyBarTiles({ ...base, width, height, filled: width * 0.6, ahead: width * 0.8 });
    expect(tiles.length).toBeGreaterThan(0);
    for (const tile of tiles) expect(tile.width).toBeGreaterThan(0);
  }
});
