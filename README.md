# 迷乱奇境 · 装备合成图

Windows x64 桌面应用。Tauri 2 和 Rust 负责窗口及全局快捷键。界面采用 React 19、shadcn/ui 和 Tailwind CSS，卡片、标签页、搜索、按钮和弹窗均使用框架组件。装备图标与配方打包在应用内，可离线查看。

古董、基础件、配件三页直接显示对应的合成关系。点击卡片可查看多级路线、替代配方与卷轴费用。默认快捷键为 Ctrl+Alt+F8、Ctrl+Alt+F9、Ctrl+Alt+F10，可在设置中单独录制或清空。原有快捷键继续使用 Windows 本地应用数据目录的 MidwayEquipment/hotkeys.json。

## 本地开发

需要 Windows WebView2、Rust MSVC、Node.js 24 和 pnpm 11.25.0。开发服务器只监听本机 127.0.0.1:1420。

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

## Windows 构建与发布

推送到主分支或向主分支提交 PR 后，[Windows build](https://github.com/Aturan/midway-equipment/actions/workflows/build.yml) 会执行 Rust 测试、TypeScript 检查、Vite 构建和 NSIS 打包。可在运行页面的 Artifacts 下载测试用安装包与便携版。普通构建无需更新签名密钥。

1. 在 [Publish Windows release](https://github.com/Aturan/midway-equipment/actions/workflows/release.yml) 选择 Run workflow 和 main 分支。
2. 输入版本号，例如 v2.0.1。首次可使用 v2.0.0，后续须高于已有版本标签。版本只覆盖本次构建，工作流不会修改源码版本。
3. 可填写补充说明。选中预发布后，稳定版客户端不会收到此版本。每次发布都占用一个版本号。
4. 工作流会测试、构建、签名并创建对应的标签和 [Release](https://github.com/Aturan/midway-equipment/releases)，附带自动生成的变更日志、安装包、便携版、安装包签名和 latest.json。

正式客户端启动时会自动检查最新稳定版，也可点击顶栏下载图标检查更新。发布首个稳定版之前，更新清单暂不可用。发现新版本后点击「下载并安装」，验证签名及版本后启动安装程序。便携版更新会转为当前用户的安装版，原便携 EXE 文件会保留。开发模式不会自动更新。

### 发布维护

- release 环境只允许 main 部署。两个环境密钥为 TAURI_SIGNING_PRIVATE_KEY（加密私钥内容）和 TAURI_SIGNING_PRIVATE_KEY_PASSWORD。私钥与密码应分别安全备份，避免丢失后旧客户端无法升级。
- src-tauri/tauri.conf.json 只包含公钥及更新地址。更新签名用于 Tauri 安装包校验，不提供 Windows Authenticode 发布者证书。
- 本地测试可运行 pnpm tauri build --ci --config scripts/unsigned.json -- --locked。正式发布使用工作流中指定的版本覆盖文件。签名构建完成后，运行 ./scripts/publish.ps1 -DryRun 可在 release-out 内检查清单和文件，不会创建标签或发布。需预先设置 GITHUB_REPOSITORY 为 Aturan/midway-equipment。
- 安装版优先使用名字以 x64-setup.exe 结尾的文件。更新源为 [最新稳定版清单](https://github.com/Aturan/midway-equipment/releases/latest/download/latest.json)。

## 参考

- [shadcn/ui 与 Vite](https://ui.shadcn.com/docs/installation/vite)
- [Tauri 与 Vite](https://v2.tauri.app/start/frontend/vite/)
- [迷乱奇境 Wiki](https://midwaywiki.com/zh/items) · [中文古董图鉴](https://midwaymadness.org/zh/antiques) · [7030 版社区合成表](https://github.com/MCDAW/miluan-chart)
