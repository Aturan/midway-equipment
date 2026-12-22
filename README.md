# 迷乱奇境 · 装备合成图

Windows x64 桌面应用。Tauri 2 和 Rust 负责窗口及全局快捷键。界面采用 React 19、shadcn/ui 和 Tailwind CSS，卡片、标签页、搜索、按钮和弹窗均使用框架组件。装备图标与配方打包在应用内，可离线查看。

古董、基础件、配件三页直接显示对应的合成关系。点击卡片可查看多级路线、替代配方与卷轴费用。默认快捷键为 Ctrl+Alt+F8、Ctrl+Alt+F9、Ctrl+Alt+F10，可在设置中单独录制或清空。原有快捷键继续使用 Windows 本地应用数据目录的 MidwayEquipment/hotkeys.json。

## 本地开发

需要 Windows WebView2、Rust MSVC、Node.js（20.19+ 或 22.12+）和 pnpm 11。开发服务器只监听本机 127.0.0.1:1420。

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev --release
```

- 修改 src 下的 React 组件和样式，Vite 会热更新窗口。
- 修改 assets/items.json 会重新载入装备数据。输入无效时，保留当前已加载的有效数据。
- 修改 src-tauri 下的 Rust 和配置会重新编译并启动桌面进程。

## 生产构建

```powershell
pnpm tauri build --no-bundle
```

生成的 Windows EXE 内嵌前端和装备数据，运行时需要 WebView2。Cargo 测试使用 `cargo test --manifest-path src-tauri/Cargo.toml --locked`。

## 参考

- [shadcn/ui 与 Vite](https://ui.shadcn.com/docs/installation/vite)
- [Tauri 与 Vite](https://v2.tauri.app/start/frontend/vite/)
- [迷乱奇境 Wiki](https://midwaywiki.com/zh/items) · [中文古董图鉴](https://midwaymadness.org/zh/antiques) · [7030 版社区合成表](https://github.com/MCDAW/miluan-chart)
