# 迷乱奇境 · 装备合成图

Windows、macOS 和 Linux 桌面应用。Tauri 2 和 Rust 负责窗口及全局快捷键。界面采用 React 19、shadcn/ui 和 Tailwind CSS，卡片、标签页、搜索、按钮和弹窗均使用框架组件。装备图标与配方打包在应用内，可离线查看。

古董、基础件、配件三页直接显示对应的合成关系。点击卡片可查看多级路线、替代配方与卷轴费用。默认快捷键为 Ctrl+Alt+F8、Ctrl+Alt+F9、Ctrl+Alt+F10，可在设置中单独录制或清空。快捷键保存到系统本地数据目录中的 MidwayEquipment/hotkeys.json。Windows 继续沿用原有路径。Linux 全局快捷键依赖 X11，Wayland 会话可能受限。

## 开发和构建

安装 Rust stable、Node.js 24、pnpm 11.25.0 及 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)。在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm tauri dev --release
```

开发服务器监听 127.0.0.1:1420。修改前端和配方数据会热更新，修改 Rust 会重新编译并重启。

```sh
cargo test --locked --manifest-path xtask/Cargo.toml
cargo test --release --locked --manifest-path src-tauri/Cargo.toml
cargo xtask build
```

默认按本机平台打包到 release-out 下的对应子目录。可以用 cargo xtask build windows 等命令显式指定本机平台。工具会检查系统及架构。跨系统出包可在 [Desktop build](https://github.com/Aturan/midway-equipment/actions/workflows/build.yml) 点 Run workflow，选择单个平台或 all。推送到 main 和提交 PR 默认测试全部目标。构建完成后从 Artifacts 下载。

| 参数 | 构建环境 | 产物 |
| --- | --- | --- |
| windows | Windows x64 | NSIS 安装包与便携 EXE |
| macos | macOS Apple Silicon | .app.tar.gz |
| macos-intel | macOS Intel | .app.tar.gz |
| linux | Ubuntu 24.04 x64 | AppImage |

Linux 下载后需要赋予 AppImage 执行权限。macOS 默认使用本地临时签名，未做 Apple 公证。Windows 版本没有 Authenticode 发布者证书。

## 手动发布与更新

1. 在 [Publish desktop release](https://github.com/Aturan/midway-equipment/actions/workflows/release.yml) 选择 Run workflow 和 main 分支。
2. 选择平台。建议正式发布选择 all，单平台发布生成的更新清单仅包含所选平台。
3. 输入版本号，例如 2.0.0 或 v2.0.0。后续版本需高于所有已有版本标签。可选填说明或勾选预发布。
4. 各平台运行 cargo xtask sign，随后统一执行 cargo xtask publish 生成一个标签、Release、更新日志及 latest.json。预发布不更新稳定版渠道。

release 环境仅开放 main，配置 TAURI_SIGNING_PRIVATE_KEY 与 TAURI_SIGNING_PRIVATE_KEY_PASSWORD 两个密钥。更新签名与系统代码签名相互独立。妥善备份私钥，避免旧客户端无法升级。

本地签名测试需设置 RELEASE_VERSION 和上述签名变量。执行 cargo xtask sign windows 后，设置 GITHUB_REPOSITORY、GITHUB_SHA，运行 cargo xtask dry-run windows 检查清单和发布参数。dry-run 不会创建标签或发布。正式发布使用 GitHub CLI 与 GH_TOKEN，另支持 NOTES 和 PREVIEW 环境变量。

正式版启动时检查最新稳定版，也可点击顶栏下载图标。发布首个稳定版前更新清单不可用。用户确认后下载并验证签名，安装后重启。Windows 便携版更新转为安装版。开发模式不自动更新。

## 参考

- [shadcn/ui 与 Vite](https://ui.shadcn.com/docs/installation/vite)
- [Tauri 与 Vite](https://v2.tauri.app/start/frontend/vite/)
- [迷乱奇境 Wiki](https://midwaywiki.com/zh/items) · [中文古董图鉴](https://midwaymadness.org/zh/antiques) · [7030 版社区合成表](https://github.com/MCDAW/miluan-chart)
