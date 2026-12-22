import { describe, expect, it } from 'vitest';
import {
  CATALOG_CATEGORIES,
  CATALOG_MODULES,
  getCatalogCounts,
  getModulesByCategory,
} from '@/features/workspace/catalog';

describe('catalog manifest', () => {
  it('contains unique module ids and exact prompt §6 module counts', () => {
    const ids = new Set(CATALOG_MODULES.map((mod) => mod.id));
    expect(ids.size).toBe(CATALOG_MODULES.length);

    expect(CATALOG_CATEGORIES.map((cat) => cat.id)).toEqual([
      'sorting',
      'linear',
      'trees',
      'hashing',
      'graphs',
      'dp',
    ]);

    expect(getModulesByCategory('sorting')).toHaveLength(7);
    expect(getModulesByCategory('linear')).toHaveLength(6);
    expect(getModulesByCategory('trees')).toHaveLength(4);
    expect(getModulesByCategory('hashing')).toHaveLength(2);
    expect(getModulesByCategory('graphs')).toHaveLength(8);
    expect(getModulesByCategory('dp')).toHaveLength(5);

    const counts = getCatalogCounts();
    expect(counts).toEqual({ total: 32, ready: 13, planned: 19 });
  });

  it('keeps unbuilt planned modules without live hrefs', () => {
    for (const mod of CATALOG_MODULES) {
      if (mod.status === 'planned') {
        expect(mod.href).toBeNull();
      } else {
        expect(mod.href).toBeTruthy();
      }
    }
  });
});
