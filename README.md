# 迷乱奇境 · 装备合成图

Windows x64 桌面应用。Tauri 2 和 Rust 负责窗口及全局快捷键。界面采用 React 19、shadcn/ui 和 Tailwind CSS，卡片、标签页、搜索、按钮和弹窗均使用框架组件。装备图标与配方打包在应用内，可离线查看。

古董、基础件、配件三页直接显示对应的合成关系。点击卡片可查看多级路线、替代配方与卷轴费用。默认快捷键为 Ctrl+Alt+F8、Ctrl+Alt+F9、Ctrl+Alt+F10，可在设置中单独录制或清空。快捷键保存到系统本地数据目录中的 MidwayEquipment/hotkeys.json。

## 开发和构建

安装 Rust stable、Node.js 24、pnpm 11.25.0 及 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)。在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm tauri dev --release
```

开发服务器监听 127.0.0.1:1420。修改前端和配方数据会热更新，修改 Rust 会重新编译并重启。

```sh
cargo test --release --locked --manifest-path src-tauri/Cargo.toml
pnpm tauri build --ci -- --locked
```

[Tauri CLI](https://v2.tauri.app/distribute/) 完成前端构建、Rust 编译和 NSIS 打包。默认在 `src-tauri/target/release/` 下生成便携版 `midway_equipment.exe`，安装包在其 `bundle/nsis/` 子目录。设置了 `CARGO_TARGET_DIR` 时，该目录替代 `src-tauri/target`。更新签名与 Windows 发布者签名相互独立，当前没有 Authenticode 发布者证书。

推送到 main 和提交 PR 时，[Windows build](https://github.com/Aturan/midway-equipment/actions/workflows/build.yml) 自动测试和构建，也可手动运行。完成后从 Artifacts 分别下载 nsis 安装包和 bin 便携版。构建不会创建 Release。

## 手动发布与更新

1. 在 [Publish Windows release](https://github.com/Aturan/midway-equipment/actions/workflows/release.yml) 选择 Run workflow 和 main 分支。
2. 输入版本号，例如 2.0.0 或 v2.0.0。后续版本需高于所有已有版本标签。可选填说明或勾选预发布。
3. 工作流仅在临时检出目录中设置版本和更新签名。官方 [tauri-action](https://github.com/tauri-apps/tauri-action) 构建并上传安装包、签名、便携版和 latest.json，创建标签与 Release，并生成更新日志。预发布不更新稳定版渠道。

release 环境仅开放 main，配置 TAURI_SIGNING_PRIVATE_KEY 与 TAURI_SIGNING_PRIVATE_KEY_PASSWORD 两个密钥。更新签名与系统代码签名相互独立。妥善备份私钥，避免旧客户端无法升级。

正式版启动时检查最新稳定版，也可点击顶栏下载图标。发布首个稳定版前更新清单不可用。用户确认后下载并验证签名，安装后重启。Windows 便携版更新转为安装版。开发模式不自动更新。

## 参考

- [shadcn/ui 与 Vite](https://ui.shadcn.com/docs/installation/vite)
- [Tauri 与 Vite](https://v2.tauri.app/start/frontend/vite/)
- [迷乱奇境 Wiki](https://midwaywiki.com/zh/items) · [中文古董图鉴](https://midwaymadness.org/zh/antiques) · [7030 版社区合成表](https://github.com/MCDAW/miluan-chart)
