# 超级PING（Super PING）

> 基于 React Native 的安卓局域网检测工具：单目标持续 Ping + /24 网段 256 设备批量扫描，ICMP 探测、Shizuku 补齐真实 MAC、结果一键导出 CSV。

一款跑在安卓手机上的网络检测 APP。打开就能用，不需要电脑。分两种模式：

- **单 PING**：盯住一个目标持续发包，每秒 1 次，60 点延迟曲线 + 累计「已发 / 收到 / 丢失」统计。
- **群 PING**：扫整个 `/24` 网段（256 个 IP），16×16 宫格实时上色，在线 / 较慢 / 有响应 / 无响应一眼看清，可切列表视图，点格子看主机详情。

![平台](https://img.shields.io/badge/Platform-Android-3DDC84) ![Expo](https://img.shields.io/badge/Expo-SDK%2055-000020) ![React Native](https://img.shields.io/badge/React%20Native-0.83-61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6)

---

## 下载安装

- **最新版 APK（v1.0.17）**：[点击直接下载 superping-v1.0.17-arm64.apk](https://github.com/12031050/Super-Ping/raw/main/releases/superping-v1.0.17-arm64.apk)
- 也可在仓库 `releases/` 目录查看历史安装包
- 适用：Android 8.0+，`arm64-v8a` 架构（绝大多数现代手机）
- 大小：约 34 MB（已开启 R8 + Hermes，仅保留 arm64-v8a）
- 安装：下载后直接打开 APK，按提示允许「安装未知来源应用」即可

---

## 功能特性

### 单 PING
- 自定义目标 IP，1 秒间隔持续探测
- 60 点延迟曲线，实时刷新
- 累计计数独立统计（已发 / 收到 / 丢失），不受曲线窗口长度限制
- 显示本机 IP 与本机 MAC

### 群 PING
- 自动读取本机 IP 并填充网段前缀（如 `192.168.1`）
- ICMP 为主探测手段（`/system/bin/ping -c 1 -W 1`），TCP 端口探测作为降级兜底
- 256 个 IP 并发扫描，扫描中实时更新进度与耗时
- 16×16 宫格 / 列表双视图，状态色区分在线、较慢、有响应、无响应
- 指标卡：在线数 / 已扫数 / 总数 / 耗时
- 扫描完成无设备时给出提示

### MAC 地址
- 通过邻居表（`/proc/net/arp`、`ip neigh`）补齐设备 MAC
- Android 11+ 普通进程读不到邻居表，可选接入 **Shizuku**（免 root）以 shell 身份读取
- Shizuku 四态细分：未安装 / 未启动 / 未授权 / 已就绪，附引导弹窗
- 状态跌落（服务被杀、手机重启、取消授权）时自动回退入口并清空 MAC，不会锁死
- 不装 Shizuku 也能正常扫 IP，只是 MAC 显示 `--`

### 数据导出
- 「保存」导出 CSV 到手机「下载」目录
- 走 MediaStore（API 29+ 免存储权限），老系统降级公共目录
- UTF-8 BOM，Excel / WPS 打开中文不乱码
- 含扫描元数据（网段、起止时间、耗时、本机 IP/MAC、在线数）+ 逐主机明细（IP、MAC、状态、延迟、探测来源）

---

## 技术栈

| 层 | 选型 |
|---|---|
| 框架 | Expo SDK 55 + React Native 0.83 + expo-router |
| 语言 | TypeScript 5.9 |
| 样式 | nativewind 4 + Tailwind CSS 3 |
| 原生 | Android Java 模块（ICMP、邻居表、Shizuku、MediaStore CSV） |
| 构建 | Gradle + R8 + Hermes + ABI split（仅 arm64-v8a） |
| 质量 | 自建 lint 脚本（oxlint / biome / tsc / app.json schema） |

---

## 本地开发

```bash
# 安装依赖
npm install

# 启动 Metro
npm start

# 运行到安卓设备 / 模拟器
npm run android

# 代码检查
npm run lint
npm run typecheck
```

> 原生模块改动后需重新 prebuild：`npx expo prebuild --platform android`。

---

## 构建 Release APK

```bash
# 1. 生成 bundle
npx expo export:embed --platform android --dev false \
  --entry-file expo-router/entry \
  --bundle-output android/app/src/main/assets/index.android.bundle \
  --assets-dest android/app/src/main/res

# 2. Gradle 打包（需配置 JAVA_HOME 与 ANDROID_HOME）
cd android
./gradlew assembleRelease

# 3. 签名（apksigner，v2 签名）
apksigner sign --ks <keystore> --ks-key-alias <alias> \
  --out app-release-signed.apk \
  app/build/outputs/apk/release/app-arm64-v8a-release-unsigned.apk
```

APK 只保留 `arm64-v8a`，开启 R8 与 Hermes 后体积约 **34 MB**（优化前约 65 MB）。

---

## 目录结构

```
src/
├── app/index.tsx          # 主页面（模式切换、扫描流程、CSV 导出）
├── components/            # UI 组件（宫格、列表、指标卡、单 PING 面板、Shizuku 引导等）
└── lib/                   # 探测逻辑、ARP/Shizuku 封装、CSV 导出、格式化
android/app/src/main/java/ # 原生模块（ping / ARP / Shizuku / CSV）
harmony-poc/               # 鸿蒙版技术验证 PoC（未编译验证）
scripts/lint.mjs           # 自建 lint 入口
```

---

## 相关版本

- **英文版**：独立副本 `手机PING-英文版`，UI 全英文化，保留中文署名。
- **鸿蒙阉割版**：因 HarmonyOS NEXT 无法读取邻居表 MAC，设计上砍掉 MAC / Shizuku 相关 UI，只保留扫 IP + 在线率；`harmony-poc/` 内为可行性验证代码。

---

## 作者

开发者：梦非常浪漫  
邮箱：12031050@qq.com

> 本项目未指定开源许可证，如需开源请自行选择合适的 License。
