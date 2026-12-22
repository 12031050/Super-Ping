# 超级 PING 鸿蒙版 — 技术验证 PoC 执行包

> 生成时间：2026-12-09
> 目的：用最小工程、最短时间回答两个决定性问题，**不碰你现有的安卓工程**
>
> 1. 鸿蒙能不能跑 ICMP 扫描局域网 IP？
> 2. 鸿蒙能不能读出邻居表里的 MAC 地址？
>
> 第 2 项是成败关键：安卓版靠 Shizuku 执行 `ip neigh` 拿 MAC，鸿蒙没有 Shizuku，
> 也没有 exec 权限，只能用 C++ NAPI 直接读系统邻居表。这一步能不能成，
> 决定鸿蒙版是"完整版"还是"只能扫 IP 的阉割版"。

---

## ⚠️ 重要声明（先看这条）

- 本机（写这份文档时）**没有 DevEco Studio、没有鸿蒙 SDK、没有鸿蒙真机**，
  所以下面所有代码**只做了代码层面的编写，没有经过编译和运行验证**。
- 代码骨架按鸿蒙 Stage 模型 + NAPI 的标准写法编排，API 签名来自华为官方文档，
  但**不同 SDK 版本/机型可能存在差异**，编译报错属于预期情况。
- 编译报错不要慌，把报错原文发回来，我按实际 SDK 调整。
- **真正的结论只有真机跑出来才算数**——尤其是 MAC 读取那一项。

---

## 一、环境准备（按顺序做）

| 项 | 要求 | 说明 |
|---|---|---|
| DevEco Studio | 5.0 或更高（建议 6.0） | 华为开发者官网下载，安装时勾选 HarmonyOS SDK |
| HarmonyOS SDK | API 12 起，建议 API 23（HarmonyOS 6.1） | 真机系统版本决定可用 API |
| Node.js | ≥ 18（你本机 22.23.4，满足） | 仅 RNOH 路线需要，纯 ArkTS PoC 用不到 |
| 鸿蒙真机 | HarmonyOS NEXT 系统 | **必须有**，MAC 读取结论只能在真机上出 |
| 华为开发者账号 | 免费注册 | 用于在开发者联盟申请调试证书、真机调试 |

> 真机调试需要在手机上打开"开发者模式"和"USB 调试"，并在 DevEco Studio 里
> 用华为账号登录、自动注册调试证书（File → Project Structure → Signing Configs，
> 勾选 Automatically generate signature）。

---

## 二、创建最小工程

1. 打开 DevEco Studio → **New > Create Project**
2. 模板选 **Empty Ability**（不是 Atomic Service）
3. 关键配置：
   - Project name：`HarmonyPoc`
   - Bundle name：随便填，例如 `com.cping.poc`
   - Language：**ArkTS**
   - Model：**Stage**
   - SDK：选你真机对应的 API 版本
4. 建好后，工程里会有 `entry/src/main/ets/pages/Index.ets`

---

## 三、放入 PoC 代码

本目录 `src/` 下已备好需要的文件：

| 文件 | 放到哪里 | 作用 |
|---|---|---|
| `src/Index.ets` | 覆盖 `entry/src/main/ets/pages/Index.ets` | 测试界面：两个按钮 + 结果展示 |
| `src/neighbor_probe.cpp` | 新建 `entry/src/main/cpp/neighbor_probe.cpp` | C++ NAPI：尝试读邻居表/IP |
| `src/CMakeLists.txt` | 覆盖 `entry/src/main/cpp/CMakeLists.txt` | NAPI 编译配置 |
| `src/libneighborprobe.d.ets` | 放 `entry/src/main/cpp/types/libneighborprobe/index.d.ets` | NAPI 类型声明 |
| `src/oh-package.json5` | 参考其注释，检查 `entry/oh-package.json5` | 依赖声明 |
| `src/module-permissions.json5` | 把 `requestPermissions` 段合入 `entry/src/main/module.json5` | 权限声明 |

具体步骤：

1. 在 `entry/src/main/` 下新建 `cpp` 目录
2. 把 `src/neighbor_probe.cpp` 和 `src/CMakeLists.txt` 复制进去
3. 把 `src/Index.ets` 覆盖到 `entry/src/main/ets/pages/Index.ets`
4. 在 `entry/src/main/cpp/types/libneighborprobe/` 下建 `index.d.ets`，内容用
   `src/libneighborprobe.d.ets`；同目录再建一个 `oh-package.json5`：
   `{ "name": "libneighborprobe.so", "types": "./index.d.ets" }`
5. 打开 `entry/oh-package.json5`，按 `src/oh-package.json5` 的注释加上依赖
6. 打开 `entry/src/main/module.json5`，把 `src/module-permissions.json5` 里的
   `requestPermissions` 数组合并进去（不要整个文件覆盖），并按注释补 `string.json`
7. 点右上角 **Sync Now**，等 Hvigor 同步完成

---

## 四、运行验证（真机）

1. USB 连上鸿蒙真机，开发者选项里允许 USB 调试
2. DevEco Studio 顶部设备下拉框选中你的真机
3. 点 ▶ Run，等安装完成
4. 在手机上依次点两个按钮：

### 测试 1：ICMP Ping
- 目标 IP 默认填你当前 Wi-Fi 的网关（通常是 `192.168.1.1` 或 `192.168.43.1`）
- 点"测试 Ping"，看返回

### 测试 2：邻居表 MAC
- 点"读取邻居表"，看返回
- 界面会把**每一步尝试的结果**都列出来：
  - `read /proc/net/arp` → 成功/失败及原因
  - `read /proc/net/neigh` → 同上
  - `netlink RTM_GETNEIGH` → 同上
  - 最终解析出的 MAC 列表

---

## 五、判定标准（照着对号入座）

### Ping 测试

| 结果 | 判定 | 后续 |
|---|---|---|
| 返回丢包率、时延 | ✅ 通过 | 直接用 `@ohos.net.ping` 封装，跟安卓版一样扫网段 |
| 报权限错误 | ⚠️ 权限问题 | 检查 `ohos.permission.INTERNET` 是否声明、真机系统版本 |
| 全部超时但手机能上网 | ⚠️ 网络限制 | 改用 TCP 端口探测兜底（安卓版早期方案） |

### MAC 测试（关键项）

| 结果 | 判定 | 后续 |
|---|---|---|
| 任一方法读出了 MAC | ✅ 通过 | 鸿蒙版可以做完整版，MAC 能显示 |
| 全部 EACCES / no such file | ❌ 不可用 | 鸿蒙版只能做"扫 IP 版"，MAC 字段显示 `--` |
| 部分方法读出，但覆盖不全 | ⚠️ 部分可用 | 做尽力而为：能读到就显示，读不到显示 `--` |
| `/proc` 读不到但 netlink 能读 | ✅ 通过 | 用 C++ netlink 方案，稳定且覆盖率可能更高 |

---

## 六、结果对应的三条路线

| PoC 结果 | 鸿蒙版路线 | 你的收益 |
|---|---|---|
| Ping ✅ + MAC ✅ | 完整移植 | UI 几乎不动，换原生层，功能与安卓版一致 |
| Ping ✅ + MAC ⚠️ | 尽力而为版 | 能扫 IP，MAC 能读多少算多少，界面加提示 |
| Ping ✅ + MAC ❌ | 阉割版 | 只扫 IP + 在线率，去掉 MAC 相关 UI，CSV 保留 |
| Ping ❌ | 暂缓 | 先解决网络权限/系统版本问题，再谈移植 |

---

## 七、工作量预估（供参考，PoC 后修正）

| 阶段 | 内容 | 说明 |
|---|---|---|
| PoC（当前） | 搭环境 + 跑两个验证 | 主要时间花在装 DevEco Studio 和申请调试证书 |
| Phase 1 | 原生模块替换 | ping 封装 + 邻居表 C++ 模块 + CSV 改 Picker |
| Phase 2 | 工程接入 | expo-harmony 或纯 RNOH，平台分支隔离 |
| Phase 3 | 签名上架 | AppGallery 审核（多一个审核队列） |

> 具体工期要在 PoC 结果出来后才能估准。**MAC 那一项的结果影响最大**：
> 如果不可用，能砍掉一整个原生模块，反而更快。

---

## 八、跑完之后

把这两个结果发回来（截图或文字都行）：

1. Ping 按钮的返回内容
2. MAC 按钮的返回内容（尤其是每一行尝试的结果）

我根据实际结果给你：
- 能跑通 → 直接开始做鸿蒙版
- 编译报错 → 按实际 SDK 改代码
- MAC 不可用 → 给你阉割版的完整设计（去掉 Shizuku 相关 UI）
