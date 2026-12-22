export const categories = ['antique', 'base', 'component'] as const;
export type Category = typeof categories[number];
export const categoryNames = { antique: '古董', base: '基础件', component: '配件' };

export interface Item {
  id: string;
  n: string;
  en: string;
  a: string[];
  t: string;
  g: string[][];
  f: number;
  old: boolean;
  img: string;
  category: Category;
  uses: string[];
  search: string;
}

export interface Catalog {
  items: Item[];
  byId: Map<string, Item>;
  version: string;
}

export function loadCatalog(raw: string): Catalog {
  const input = JSON.parse(raw.replace(/^\uFEFF/, '')) as { items: Item[]; version: string };
  if (!Array.isArray(input.items) || input.items.length === 0 || typeof input.version !== 'string') {
    throw new Error('装备数据缺少物品或版本');
  }
  const items: Item[] = input.items.map(item => {
    if (!item.id || !item.n || !Array.isArray(item.g) || !item.g.every(row => Array.isArray(row) && row.length)) {
      throw new Error('装备或配方格式无效');
    }
    return { ...item, category: 'base', uses: [], search: [item.n, item.en, ...item.a].join(' ').toLowerCase() };
  });
  const byId = new Map(items.map(item => [item.id, item]));
  if (byId.size !== items.length) throw new Error('装备 ID 重复');
  const remaining = new Map<string, number>();
  const ready: Item[] = [];
  for (const item of items) {
    const parts = new Set(item.g.flat());
    remaining.set(item.id, parts.size);
    if (parts.size === 0) ready.push(item);
    for (const id of parts) {
      const part = byId.get(id);
      if (!part) throw new Error(`${item.n} 缺少配件 ${id}`);
      part.uses.push(item.id);
    }
  }
  let seen = 0;
  while (ready.length) {
    const item = ready.pop()!;
    seen++;
    for (const id of item.uses) {
      const count = remaining.get(id)! - 1;
      remaining.set(id, count);
      if (count === 0) ready.push(byId.get(id)!);
    }
  }
  if (seen !== items.length) throw new Error('存在循环合成路线');
  items.forEach(item => {
    item.category = !item.g.length ? 'base' : item.t === 'antique' && !item.uses.length ? 'antique' : 'component';
  });
  return { items, byId, version: input.version };
}

export function countParts(recipe: string[]) {
  const counts = new Map<string, number>();
  recipe.forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1));
  return [...counts];
}

export function findItems(catalog: Catalog, category: Category, query: string) {
  const q = query.trim().toLowerCase();
  const matches = (id: string) => catalog.byId.get(id)!.search.includes(q);
  return catalog.items.filter(item => item.category === category && (
    !q || item.search.includes(q) ||
    (category !== 'base' && item.g.some(recipe => recipe.some(matches))) ||
    (category === 'base' && item.uses.some(matches))
  ));
}
