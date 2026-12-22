import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { check, type Update } from '@tauri-apps/plugin-updater';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { native } from './desktop';

export function UpdateControl() {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState('');
  const [update, setUpdate] = useState<Update | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  async function refresh() {
    setBusy(true);
    setStatus('正在检查更新…');
    try {
      const result = await check({ timeout: 15000 });
      setUpdate(result);
      setStatus(result ? '' : '当前已是最新版本。');
    } catch {
      setStatus('未能获取更新信息。请检查网络或稍后重试。');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!native) return;
    void getVersion().then(setVersion);
    if (import.meta.env.PROD) void refresh();
  }, []);
  useEffect(() => () => { if (update) void update.close(); }, [update]);

  async function install() {
    if (!update || busy) return;
    setBusy(true);
    setStatus('正在下载安装包…');
    let total = 0;
    let received = 0;
    try {
      await update.downloadAndInstall(message => {
        if (message.event === 'Started') total = message.data.contentLength ?? 0;
        if (message.event === 'Progress') {
          received += message.data.chunkLength;
          if (total) setStatus('正在下载 ' + Math.floor(received * 100 / total) + '%');
        }
        if (message.event === 'Finished') setStatus('正在验证签名并启动安装程序…');
      }, { timeout: 180000 });
      await invoke('restart_after_update');
    } catch {
      setStatus('更新未完成，请检查网络或安装包签名后重试。');
      setBusy(false);
    }
  }

  if (!native) return null;
  const installing = busy && !!update;
  return <>
    <Button variant="ghost" size="sm" aria-label="检查更新" title="检查更新"
      className={update ? 'text-primary' : ''} onClick={() => setOpen(true)}>
      <Download />{update && '新版本'}
    </Button>
    <Dialog open={open} onOpenChange={next => { if (!installing) setOpen(next); }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{update ? '发现新版本 ' + update.version : '应用更新'}</DialogTitle>
          <DialogDescription>当前版本 {version} · 稳定版</DialogDescription>
        </DialogHeader>
        {update && <>
          <p className="max-h-[40vh] overflow-auto whitespace-pre-wrap text-sm break-words">{update.body || '暂无更新说明。'}</p>
          <p className="text-sm text-muted-foreground">安装时将关闭应用并在完成后重新启动。Windows 便携版将改用安装版。</p>
        </>}
        {status && <p role="status" className="text-sm">{status}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={installing} onClick={() => setOpen(false)}>关闭</Button>
          {update ? <Button disabled={busy || import.meta.env.DEV} onClick={install}>下载并安装</Button>
            : <Button disabled={busy} onClick={refresh}>检查更新</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
