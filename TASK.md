# Chess App - Tasks for Codex CLI

## 当前项目状态

React + TypeScript + Vite + Capacitor Android 国际象棋训练 App。

## 需要修复的问题

### 1. 测试失败 (1个)
`src/data/course.test.ts` 中的 `tacticPuzzles` 测试失败：

```
Invalid move: 1.Ne3
```

**根因**：`src/data/extractedPuzzles.ts` 中 `lowerBookPuzzles` 数组很多条目的 `solution` 字段包含 PGN 格式的行号（如 `"1.Ne3 Rd3 2.Kc2 ... ½-½"`）。测试按空格 split 后得到 `['1.Ne3', 'Rd3', ...]`，但 chess.js 不认 `1.Ne3`，只认 `Ne3`。

**修复方案**：写一个 TypeScript/Python 脚本或直接在数据源中，对 `lowerBookPuzzles` 数组中每个 `solution` 做清洗：
- 去掉行号 `1.` `2.` `3.` 等前缀（用正则 `\d+\.` 去掉）
- 去掉结果标记：`1-0`, `0-1`, `½-½`, `*`
- 过滤空字符串 token
- 用空格连接干净的着法

处理后预期：`"1.Ne3 Rd3 2.Kc2 Rxe3 ½-½"` → `"Ne3 Rd3 Kc2 Rxe3"`

需要清洗的条目在 `extractedPuzzles.ts` 中 `lowerBookPuzzles` 数组里，大约 114 条（line ~230 到 line ~700 之间的 `solution:` 字段）。

### 2. 验证通过后构建 APK
一旦测试通过（`npx vitest run` 全绿），执行以下命令构建 APK：
1. `npm run build` (TypeScript + Vite build)
2. `npx cap sync android`
3. `cd android && ./gradlew assembleDebug`

APK 会输出到 `android/app/build/outputs/apk/debug/app-debug.apk`

### 项目目录结构
- `src/` - React App 源码
  - `data/extractedPuzzles.ts` - 题库数据（含需要修复的 solution 字段）
  - `data/course.ts` - course 定义
  - `data/course.test.ts` - 测试（需要修复）
- `extracted/` - 提取的 JSON 数据文件
- `android/` - Capacitor Android 项目
- `package.json` - 依赖和脚本

## 约束
- 用 `--sandbox workspace-write` 模式运行
- 添加 `--add-dir /home/harrison/projects/Chess` 以允许写文件
- 不要改测试逻辑，只改数据（extractedPuzzles.ts 中的 solution 字段）
