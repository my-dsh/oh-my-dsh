# Agent Note: 会话等待提醒覆盖层在用户有待办时渲染 Canvas2D 3D 面板

Status: implemented

[English](2026-08-22-session-attention-overlay.md) | 中文

## 问题

后台会话完成 AI 回复、或停在审批 / 计划审阅 / 提问上时，用户在重新打开侧边栏之前得不到页面内的信号。动态原型（`notify-1`）验证了形态——一个订阅 `useSessions` 的 `shell.overlay` 条目，在有待办时显示 3D 动画——但已发布插件无法照此交付：原型从运行时 CDN `<script>` 加载 three.js，是一条不适合可安装包的网络依赖，且 WebGL 渲染路径在逐文件 100% 覆盖率门禁下不可达（jsdom 无 WebGL 上下文）。

## 决策

**已发布包 `@deepseek-ai/dsh-client-ui-session-attention` 在 Canvas2D 上下文上手写投影绘制 3D 效果，而非 three.js。** 粒子位于球面、做 3D 旋转、经透视投影到 2D（`scene.ts`）；帧计算（`computeScene`）是关于时间并按提醒种类分派的纯函数，`paintFrame` 是唯一的画布触点。投影数学、深度排序、深度衰减与每类几何均可在无画布下单元测试，因此包在 jsdom 中达成 100% 覆盖率，无网络或 WebGL 依赖。

**所有可绘制元素都以加法混合贴同一张预渲染光晕精灵，且 `paintFrame` 清空完整设备像素位图。** 若只清 CSS 尺寸区域而位图按 `devicePixelRatio` 放大，任何非 1 DPR 的屏幕都会让旧像素堆积成实心色块，因此清屏使用与位图相同的比率。场景数值常量是经由浏览器内实时原型调校的审美选择，并非推导值。

**四套互不相同的场景之一随「当前最高优先级提醒种类」播放，让用户一眼分辨是哪类提醒。** `approval` 是旋转的透镜星系——发光的粒子壳层围绕呼吸的核心旋转，外侧一条倾斜轨道环上有一颗带渐隐拖尾的亮彗星；`plan-review` 是雷达扫描——两条同心虚线环上一根带目标点的旋转径向光臂；`question` 是回声——呼吸的核心向外脉冲扩散、逐圈淡出的波纹环；`completed` 是平稳的呼吸辉光——一颗缓慢环绕的柔和光环。场景主色跟随同一个最高优先级种类，动画与配色保持一致。

**覆盖层持续可见，而非徽章。** 条目在有待办期间持续渲染，而非收成需用户点开的点；用户直接看到动画与等待行。每行带有该会话的状态色与本地化种类标签，点击行即打开该会话，浏览器标签页标题加 `(N)` 前缀使提醒在标签页切到后台时仍可见。所有等待会话处理完、所有后台回复打开后，覆盖层整体消失。

**提醒选择与侧边栏状态点同源。** `selectAttention` 从 `useSessions`（与侧边栏点同源的数据流）派生行。`pendingInteraction`（`approval` / `plan-review` / `question`）是琥珀色等待点；`completed` 的后台会话（跑完且当前未选中、尚未打开）是绿色已完成提醒。当前会话不会作为完成项出现；同一会话若有待处理交互则优先于完成。行按种类优先级再按会话 id 排序，至多五行后跟“还有 N 个…”的尾巴。主色跟随当前最高优先级种类；仅完成的面板使用绿色主题。

**无 Host 半边、无 locale 命名空间。** Host 半边为空 apply；本插件是纯展示，不持有 Host 端行为。文案走注入的中文默认值而非标准本地化席位，因此切换语言不会重译面板——接入 `dsh-client-locale` 是一项后续本地化工作。

## 考虑过的替代方案

**按动态原型那样从 CDN `<script>` 加载 three.js 的 WebGL 场景。** 对已发布包被否决：运行时 CDN 加载是一条网络依赖，且 WebGL 渲染路径在逐文件 100% 覆盖率门禁下不可达（jsdom 无 WebGL 上下文）。Canvas2D 保持效果零依赖、可完整测试，同时仍是真正的 3D 投影。

**自动收成角落徽章、用户点击再展开。** 被否决：需求是在有待办期间直接看到动画，而非折叠到一次交互之后。

## 后果

切到后台的标签页用户在标题看到提醒，回到页面看到持续的 3D 面板与每个等待会话的名字和颜色，直到处理完每一个。面板在独立的 [`dsh-session-attention` 仓库](https://github.com/my-dsh/dsh-session-attention)中以 bundle `@deepseek-ai/dsh-session-attention`（一个 `cordis.patch.yml` 行）发布，可安装到任何 web 界面 profile 上；树内副本包已删除，profile 安装是唯一来源。

## 测试

`attention.client.spec.ts`、`scene.client.spec.ts`、`panel.client.spec.tsx`、`apply.client.spec.tsx` 在包尚在树内时覆盖纯选择、投影数学、面板渲染与 `shell.overlay` 注册；它们随抽取迁入独立仓库，覆盖层的后续测试由该仓库负责。`apps/web/tests/session-attention.snapshot.ts` assembled-boot 测试随树内包一并删除：assembled 通道只组合 base 与 web-app 两个 bundle，抽取之后它无法再挂载该覆盖层。

## 相关

- [槽位系统标准](../../archived/architecture/2026-07-22-slot-type-chain-implementation.md)——覆盖层条目使用的 `ctx.slots.inject` 延迟注册。
- [包不变量运行时契约](../../archived/architecture/2026-07-19-package-invariant-runtime-contracts.md)——本包遵循的空不变量伴随模式。
- [修复 pendingInteraction 数据流与独立 bundle](../bug-fix/2026-08-28-session-attention-pending-interaction-fix.zh.md)——数据源修复与 bundle 提取。
