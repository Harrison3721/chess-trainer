# ChessCoach

中文国际象棋教学 App 首版，Android 优先，基于 React + Vite + Capacitor。

## 技术路线

- `chess.js`：棋规与合法性
- `react-chessboard`：棋盘交互
- 自带轻量局面评估 / MiniMax：教学提示、风格化电脑与复盘
- `Capacitor Android`：Android 壳工程
- `Vitest`：自动化测试

## 已交付

- 首次综合评估页
- 能力雷达与中文结论
- 自动训练计划
- 专项训练轨道与弱项补课建议
- 人机对战与三种教练模式
- 对局后诊断闭环
- Android 工程骨架：`android/`

## 当前内容规模

- 战术题覆盖：将杀、捉双、牵制、串击、闪击、中间着、引离、过载、防守题、安静手
- 理解题覆盖：开局原则、开局节奏、弃兵补偿、候选着、强制手、变化停止点、换子、弱格
- 残局覆盖：王兵、后王杀王、车王杀王、对王关键格、车兵、轻子协调
- 对战预设覆盖：慢棋、常规速度、优势兑现、劣势防守、残局、王翼进攻、黑方防守

## 运行

```bash
npm install
npm run dev
```

## 测试

```bash
npm run test
```

## 同步到 Android

```bash
npm run android:sync
```

## 打包可安装 APK

```bash
npm run android:apk
```

生成路径：

```text
android/app/build/outputs/apk/debug/app-debug.apk
```
