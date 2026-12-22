import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { ArrowLeft, Layers3, Eye, EyeOff, Gem, Box, Blocks, SearchX, Maximize2, Minimize2, Search, Settings2, TriangleAlert, X } from 'lucide-react';
import { UpdateControl } from './UpdateControl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import rawCatalog from '../assets/items.json?raw';
import { categories, categoryNames, findItems, loadCatalog, countParts } from './catalog';
import type { Catalog, Category, Item } from './catalog';
import { bootstrap, defaults, listenShortcut, native, saveHotkeys, setTopmost, toggleFullscreen } from './desktop';
import type { Bindings, Preferences } from './desktop';

const tabIcons = [Gem, Box, Blocks];

const sources = [
  ['迷乱奇境 Wiki', 'https://midwaywiki.com/zh/items'],
  ['中文古董图鉴', 'https://midwaymadness.org/zh/antiques'],
  ['中文古董配方', 'https://dotacounterpick.com/zh/midway-of-madness/antiques'],
  ['7030 版社区合成表', 'https://github.com/MCDAW/miluan-chart'],
] as const;

const loadView = () => {
  try {
    localStorage.removeItem('equipment-roomy');
    const view = JSON.parse(localStorage.getItem('equipment-view') ?? '{}');
    return {
      category: categories.includes(view.category) ? view.category as Category : 'antique' as const,
      query: typeof view.query === 'string' ? view.query : '',
    };
  } catch { return { category: 'antique' as const, query: '' }; }
};

const hiddenKey = 'equipment-hidden-components';

function loadHidden(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(hiddenKey) ?? '[]');
    if (Array.isArray(ids)) return new Set(ids.filter(id => typeof id === 'string'));
  } catch { /* Ignore malformed preferences. */ }
  return new Set();
}

export function App() {
  const [hidden, setHidden] = useState(loadHidden);
  const [showHidden, setShowHidden] = useState(false);
  const [startupView] = useState(loadView);
  const [category, changeCategory] = useState<Category>(startupView.category);
  const [query, setQuery] = useState(startupView.query);
  const [settings, setSettings] = useState<Preferences>(defaults);
  const [fullscreen, setFullscreen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [warning, setWarning] = useState('');
  const capture = useRef<((category: Category) => void) | null>(null);
  const bootstrapped = useRef(false);
  const parsed = useMemo(() => {
    try { return { data: loadCatalog(rawCatalog), error: '' }; }
    catch (error) { return { data: null, error: String(error) }; }
  }, [rawCatalog]);
  const [lastValid, setLastValid] = useState(parsed.data);
  useEffect(() => { if (parsed.data) setLastValid(parsed.data); }, [parsed.data]);
  const catalog = parsed.data ?? lastValid;

  function toggleHidden(id: string) {
    const next = new Set(hidden);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    try {
      localStorage.setItem(hiddenKey, JSON.stringify([...next]));
      setHidden(next);
    } catch {
      setWarning('无法保存隐藏列表，请检查本地存储。');
    }
  }

  const categoryRef = useRef(category);
  function selectTab(tab: Category) {
    if (tab === categoryRef.current) return;
    categoryRef.current = tab;
    setShowHidden(false);
    changeCategory(tab);
    setQuery('');
    setSelected(null);
  }
  useEffect(() => {
    let disposed = false;
    let stop: (() => void) | undefined;
    async function start() {
      try {
        stop = await listenShortcut(tab => {
          if (capture.current) capture.current(tab);
          else selectTab(tab);
        });
        if (disposed) { stop(); return; }
        const state = await bootstrap();
        if (disposed) return;
        setSettings(state.settings);
        setFullscreen(state.fullscreen);
        setWarning(state.warning ?? '');
        if (!bootstrapped.current && state.selected) selectTab(state.selected);
        bootstrapped.current = true;
      } catch (error) {
        if (!disposed) setWarning(String(error));
      }
    }
    void start();
    return () => { disposed = true; stop?.(); };
  }, []);
  useEffect(() => {
    localStorage.setItem('equipment-view', JSON.stringify({ category, query }));
  }, [category, query]);

  const matches = useMemo(() => catalog ? findItems(catalog, category, query) : [], [catalog, category, query]);
  const items = useMemo(() => !showHidden ? matches.filter(item => !hidden.has(item.id)) : matches,
    [showHidden, matches, hidden]);
  const hiddenCount = catalog?.items.filter(i => i.category === category && hidden.has(i.id)).length ?? 0;
  const detail = selected && catalog ? catalog.byId.get(selected) : undefined;
  const viewport = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (category === 'component') viewport.current?.scrollTo(0, 0);
  }, [category, query]);
  useLayoutEffect(() => {
    const scroll = viewport.current;
    const board = grid.current;
    if (category === 'component') return;
    if (!scroll || !board || !items.length) return;
    let pending = 0;
    const fit = () => {
      const width = scroll.clientWidth;
      const height = scroll.clientHeight;
      const antique = category === 'antique';
      const max = antique ? 5 : 6;
      const minWidth = antique ? 218 : 212;
      const last = Math.max(1, Math.min(max, Math.floor((width + 6) / (minWidth + 6)), items.length));
      const first = antique ? Math.min(last, Math.ceil(width / 380)) : last;
      const start = antique ? (width >= 1900 ? 17 : width >= 1400 ? 16 : 14) : 15;
      // Try spacious cards first. Only tighten when the complete set needs it.
      const sizes = Array.from({ length: start - (width < 900 ? 13 : 10) + 1 }, (_, i) => start - i);
      const apply = (columns: number, font: number) => {
        const space = width < 900 ? 1 : Math.min(1, (font - 10) / 5);
        const pad = Math.round(2 + space * (antique ? 20 : 11));
        board.classList.toggle('compact', font === 10);
        board.style.setProperty('--columns', String(columns));
        board.style.setProperty('--font', font + 'px');
        board.style.setProperty('--pad', pad + 'px');
        board.style.setProperty('--gap', Math.round(3 + space * (antique ? 15 : 9)) + 'px');
        board.style.maxWidth = Math.min(width, columns * (antique ? 580 : 430)) + 'px';
      }
      let best = { columns: first, font: start, needed: Infinity };
      for (const font of sizes) {
        for (let columns = first; columns <= last; columns++) {
          apply(columns, font);
          const needed = board.getBoundingClientRect().height;
          if (needed <= height) return;
          if (needed < best.needed) best = { columns, font, needed };
        }
      }
      apply(best.columns, best.font);
    };
    const resize = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(fit); };
    const observer = new ResizeObserver(resize);
    observer.observe(scroll);
    fit();
    return () => { observer.disconnect(); cancelAnimationFrame(pending); };
  }, [items, category]);

  async function full() {
    try { setFullscreen(await toggleFullscreen()); }
    catch (error) { setWarning(String(error)); }
  }

  return <Tabs className="app" value={category} onValueChange={value => selectTab(value as Category)} asChild>
    <main>
      <header className="app-header">
        <div className="title"><span><Layers3 /></span><h1>迷乱奇境</h1><small>装备合成图</small></div>
        <div className="window-actions">
          <div className="search">
            <Search className="search-icon" aria-hidden />
            <Input aria-label="搜索装备或配件" placeholder="搜索装备或配件"
              value={query} onChange={event => setQuery(event.target.value)} />
            {query && <Button type="button" variant="ghost" size="icon-xs" className="search-clear"
              aria-label="清空搜索" onClick={() => setQuery('')}><X /></Button>}
          </div>
          <UpdateControl />
          <Button size="icon" variant="ghost" aria-label={fullscreen ? '退出全屏' : '全屏'} title={fullscreen ? '退出全屏' : '全屏'} onClick={full}>
            {fullscreen ? <Minimize2 /> : <Maximize2 />}
          </Button>
          <Button size="icon" variant="ghost" aria-label="设置" title="设置" onClick={() => setSettingsOpen(true)}><Settings2 /></Button>
        </div>
      </header>
      {(warning || parsed.error) && <Alert className="notice" variant="destructive">
        <TriangleAlert /><AlertDescription>{warning || (catalog ? '装备数据有误，继续显示上一份有效数据。' : parsed.error)}</AlertDescription>
      </Alert>}
      <TabsContent value={category} key={category} className="inventory">
        <div className="inventory-toolbar">
          <TabsList variant="line" aria-label="装备分类">
            {categories.map((tab, index) => {
              const Icon = tabIcons[index];
              return <TabsTrigger key={tab} value={tab} data-tab={tab} title={settings.tabs[index] || undefined}>
                <Icon />{categoryNames[tab]}<span>{tab === category ? items.length : catalog?.items.filter(i => i.category === tab && !hidden.has(i.id)).length}</span>
              </TabsTrigger>;
            })}
          </TabsList>
          <div className="visibility-filter">
            <Switch id="show-hidden" checked={showHidden} onCheckedChange={setShowHidden} />
            <Label htmlFor="show-hidden">同时显示隐藏的{hiddenCount > 0 && <span>（{hiddenCount}）</span>}</Label>
          </div>
          <div className="legend">
            {category !== 'base' && <span>合成材料</span>}
            {category === 'base' && <span className="forward">后续成品</span>}
          </div>
        </div>
        <div className="inventory-viewport" ref={viewport}>
          {catalog && items.length
            ? <div className="equipment-grid" data-category={category} ref={grid}>{items.map(item => <EquipmentCard key={item.id} item={item} catalog={catalog} hidden={hidden.has(item.id)} toggleHidden={toggleHidden} open={setSelected} />)}</div>
            : matches.length > 0
              ? <div className="empty"><EyeOff />{query ? '匹配的装备均已隐藏' : '所有装备均已隐藏'}
                  <Button variant="outline" onClick={() => setShowHidden(true)}>同时显示隐藏的</Button>
                </div>
              : <div className="empty"><SearchX />未找到匹配装备{query && <Button variant="outline" onClick={() => setQuery('')}>清空搜索</Button>}</div>}
        </div>
      </TabsContent>
      {settingsOpen && <SettingsDialog preferences={settings} capture={capture}
        onClose={() => setSettingsOpen(false)} openSources={() => { setSettingsOpen(false); setSourcesOpen(true); }}
        onChange={updated => { setSettings(updated); setWarning(''); }}
      />}
      {catalog && detail && <DetailDialog catalog={catalog} item={detail} hidden={hidden.has(detail.id)} toggleHidden={toggleHidden} onSelect={setSelected} onClose={() => setSelected(null)} />}
      <Dialog open={sourcesOpen} onOpenChange={setSourcesOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>数据来源</DialogTitle>
            <DialogDescription>迷乱奇境 Wiki 快照 {catalog?.version}。</DialogDescription>
          </DialogHeader>
          <div className="sources">
            {sources.map(([label, href]) => <a key={href} href={href} target="_blank" rel="noreferrer">{label}</a>)}
            <p>玄冥盾牌、恢复头巾和王者之戒的旧版配方已标注。</p>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setSourcesOpen(false)}>关闭</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  </Tabs>;
}

function Parts({ ids, catalog, onSelect }: { ids: string[]; catalog: Catalog; onSelect: (id: string) => void }) {
  return <span className="parts">{countParts(ids).map(([id, count]) => {
    const part = catalog.byId.get(id)!;
    const content = <>
      <img src={part.img} alt="" draggable={false} />
      <span>{part.n}</span>
      {count > 1 && <b>×{count}</b>}
    </>;

    return <button key={id} type="button" className="part" title={part.n}
      onClick={event => { event.stopPropagation(); onSelect(id); }}>
      {content}
    </button>;
  })}</span>;
}

function EquipmentCard({ item, catalog, open, hidden, toggleHidden }: {
  item: Item; catalog: Catalog; open: (id: string) => void; hidden: boolean; toggleHidden: (id: string) => void;
}) {
  const action = hidden ? '取消隐藏' : '隐藏';
  return <Card className="gear-card" onClick={() => open(item.id)} data-item={item.id} data-hidden={hidden || undefined}>
    <CardHeader className="gear-header">
      <img src={item.img} alt="" width={30} height={21} draggable={false} />
      <CardTitle className={item.category === 'antique' ? 'antique-name' : undefined}>
        <button type="button" className="gear-name" aria-label={`查看${item.n}的合成信息`}>{item.n}</button>
      </CardTitle>
      <button type="button" className="visibility-button"
        title={action} aria-label={action + item.n}
        onClick={event => { event.stopPropagation(); toggleHidden(item.id); }}>
        {hidden ? <Eye /> : <EyeOff />}
      </button>
    </CardHeader>
    <CardContent className="gear-content">
      {item.g.map((recipe, index) => <div className="relation" key={index} aria-label="合成材料">
        <Parts ids={recipe} catalog={catalog} onSelect={open} />
      </div>)}
      {item.category === 'base' && <div className="relation forward" aria-label="后续成品">
        {item.uses.length ? <Parts ids={item.uses} catalog={catalog} onSelect={open} /> : <span className="muted">无后续合成</span>}
      </div>}
    </CardContent>
  </Card>;
}

function chord(event: KeyboardEvent) {
  if (!event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) return '';
  const physical = event.code.replace(/^(?:Key|Digit)/, '');
  const allowed = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4])|Arrow(?:Up|Down|Left|Right)|Space|Home|End|PageUp|PageDown|Insert|Delete|Backspace|Enter|Tab|Numpad[0-9])$/;
  if (!allowed.test(physical)) return '';
  return [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', event.metaKey && (/Mac/.test(navigator.platform) ? 'Cmd' : 'Super'), physical].filter(Boolean).join('+');
}

function SettingsDialog({ preferences, capture, onClose, openSources, onChange }: {
  preferences: Preferences; capture: MutableRefObject<((tab: Category) => void) | null>;
  onClose: () => void; openSources: () => void; onChange: (value: Preferences) => void;
}) {
  const [draft, setDraft] = useState<Bindings>([...preferences.tabs]);
  const [recording, record] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [changingTop, setChangingTop] = useState(false);
  function update(index: number, text: string) {
    setDraft(values => values.map((value, i) => i === index ? text : value) as Bindings);
    setError('');
  }
  useEffect(() => {
    if (recording === null) return;
    const accept = (text: string) => { update(recording, text); record(null); };
    capture.current = tab => accept(preferences.tabs[categories.indexOf(tab)]);
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        record(null);
        return;
      }
      const key = chord(event);
      if (key) {
        event.preventDefault();
        event.stopImmediatePropagation();
        accept(key);
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); capture.current = null; };
  }, [recording, preferences.tabs, capture]);

  async function save() {
    setSaving(true); record(null); setError('');
    try { onChange(await saveHotkeys(draft)); onClose(); }
    catch (error) { setError(String(error)); }
    finally { setSaving(false); }
  }
  async function topmost(enabled: boolean) {
    setChangingTop(true);
    try { await setTopmost(enabled); onChange({ ...preferences, topmost: enabled }); }
    catch (error) { setError(String(error)); }
    finally { setChangingTop(false); }
  }

  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <DialogContent className="settings-dialog" showCloseButton={false}>
      <DialogHeader>
        <DialogTitle>快捷键与窗口</DialogTitle>
        <DialogDescription>使用全局快捷键直接切换分类，留空即可禁用。</DialogDescription>
      </DialogHeader>
      <div className="shortcut-fields">
        {categories.map((tab, index) => <div className="shortcut-group" key={tab}>
          <Label htmlFor={`shortcut-${tab}`}>{categoryNames[tab]}</Label>
          <div className="shortcut-field">
            <Input id={`shortcut-${tab}`} value={draft[index]} placeholder="未绑定" disabled={recording === index}
              onChange={event => update(index, event.target.value)} />
            <Button variant={recording === index ? 'default' : 'outline'} onClick={() => record(recording === index ? null : index)}>
              {recording === index ? '按下组合键…' : '录制'}
            </Button>
            <Button variant="ghost" onClick={() => { update(index, ''); record(null); }}>清空</Button>
          </div>
        </div>)}
      </div>
      <div className="settings-footer">
        <div className="topmost-control">
          <Switch id="topmost" checked={preferences.topmost} disabled={!native || changingTop || saving} onCheckedChange={value => void topmost(value)} />
          <Label htmlFor="topmost">窗口置顶</Label>
        </div>
        <Button size="sm" variant="ghost" onClick={openSources}>数据来源</Button>
      </div>
      {error && <Alert variant="destructive"><TriangleAlert /><AlertDescription>{error}</AlertDescription></Alert>}
      <DialogFooter>
        <Button variant="ghost" onClick={() => { setDraft(defaults().tabs); record(null); setError(''); }}>恢复默认快捷键</Button>
        <Button variant="outline" onClick={onClose} disabled={saving}>取消</Button>
        <Button onClick={() => void save()} disabled={saving || changingTop}>{saving ? '保存中…' : '保存'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

type TreeProps = {
  catalog: Catalog;
  forward: boolean;
  onSelect: (id: string) => void;
};

// The catalog rejects cycles. Keep shared descendants on each distinct path.
function Branch({ item, count = 1, current = false, ...tree }: TreeProps & {
  item: Item; count?: number; current?: boolean;
}) {
  const { catalog, forward, onSelect } = tree;
  const children = (ids: string[]) => <ul>{countParts(ids).map(([id, quantity]) =>
    <Branch key={id} item={catalog.byId.get(id)!} count={quantity} {...tree} />
  )}</ul>;
  const label = <><img src={item.img} alt="" />{item.n}{count > 1 && <b>×{count}</b>}</>;
  return <li data-node={item.id}>
    {current ? <span className="tree-node current">{label}</span> :
      <button type="button" className="tree-node" onClick={() => onSelect(item.id)}>{label}</button>}
    {forward ? (item.uses.length > 0 && children(item.uses)) :
      item.g.length > 1 ? <ul>{item.g.map((recipe, i) =>
        <li key={i}><span className="tree-node variant">配方 {i + 1}</span>{children(recipe)}</li>
      )}</ul> : item.g.length === 1 && children(item.g[0])}
  </li>;
}

function DetailDialog({ catalog, item, hidden, toggleHidden, onSelect, onClose }: {
  hidden: boolean; toggleHidden: (id: string) => void;
  catalog: Catalog; item: Item; onSelect: (id: string) => void; onClose: () => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const action = hidden ? '取消隐藏' : '隐藏';
  const detailedRecipes = item.g.map((recipe, index) => ({
    index,
    parts: countParts(recipe).filter(([id]) => catalog.byId.get(id)!.g.length > 0),
  })).filter(group => group.parts.length > 0);
  const [history, setHistory] = useState<string[]>([]);
  function visit(id: string) {
    setHistory(previous => [...previous, item.id]);
    onSelect(id);
  }
  function back() {
    onSelect(history[history.length - 1]);
    setHistory(previous => previous.slice(0, -1));
  }
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="detail-dialog" showCloseButton={false}
      onOpenAutoFocus={event => { event.preventDefault(); closeButton.current?.focus(); }}>
      <div className="detail-heading">
        <DialogHeader>
          <DialogTitle className="detail-title"><img src={item.img} alt="" />{item.n}</DialogTitle>
          <DialogDescription>{categoryNames[item.category]} · 装备合成关系</DialogDescription>
        </DialogHeader>
        <button type="button" aria-label={action + item.n} title={action} data-hidden={hidden || undefined}
          onClick={() => toggleHidden(item.id)}>{hidden ? <Eye /> : <EyeOff />}</button>
      </div>
      <div className="detail-scroll" key={item.id}>
        {item.g.length > 0 && <section className="detail-section">
          <h2>合成配方</h2>
          <ul className="recipes">
            {item.g.map((recipe, index) => <li key={index}>
              {item.g.length > 1 && <strong>配方 {index + 1}</strong>}
              <Parts ids={recipe} catalog={catalog} onSelect={visit} />
              {item.f ? <span className="recipe-cost">卷轴 {item.f} 金</span> : null}
            </li>)}
          </ul>
          {item.old && <Badge variant="outline">7030 版补充配方</Badge>}
        </section>}
        {detailedRecipes.length > 0 && <section className="detail-section">
          <h2>配方详情</h2>
          {detailedRecipes.map(({ index, parts }) => <div className="recipe-group" key={index}>
            {item.g.length > 1 && <h3>配方 {index + 1}</h3>}
            <ul className="route-tree upstream">
              {parts.map(([id, count]) =>
                <Branch key={id} item={catalog.byId.get(id)!} count={count} catalog={catalog} forward={false} onSelect={visit} />
              )}
            </ul>
          </div>)}
        </section>}
        {item.uses.length > 0 && <section className="detail-section">
          <h2>后续合成</h2>
          <ul className="route-tree downstream">
            <Branch item={item} catalog={catalog} forward current onSelect={visit} />
          </ul>
        </section>}
        {!item.g.length && !item.uses.length && <p>无合成关系。</p>}
      </div>
      <DialogFooter>
        {history.length > 0 && <Button className="mr-auto" variant="outline" size="icon" aria-label="返回" title="返回" onClick={back}><ArrowLeft /></Button>}
        <Button ref={closeButton} variant="outline" onClick={onClose}>关闭</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
