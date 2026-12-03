# Vue Liquid Glass

Vue 3 + TypeScript + WebGL2 的液态玻璃组件库，自带渲染引擎、GLSL 着色器、弹簧物理与 DOM 背景采样。

只有一个 Playground 页面，用于展示与调试六个组件；没有文档站、服务端和主题系统。

## 命令

```bash
npm install
npm run dev             # 启动 Playground
npm run type-check      # vue-tsc 类型检查
npm run build           # 类型检查 + 组件库 + Playground
npm run build:lib       # 只构建 dist/lib（ESM + d.ts + style.css）
npm run build:playground# 只构建 dist/playground
npm test                # Vitest：引擎、组件、SSR
npm run pack:check      # npm pack --dry-run
```

## 作为 npm 组件库使用

```bash
npm install vue-liquid-glass
```

```ts
import { createApp } from 'vue'
import {
  GlassButton,
  GlassActionButton,
  GlassTabs,
  GlassSlideToConfirm,
  GlassCard,
  GlassSelect,
  GlassLiquidPlugin,
} from 'vue-liquid-glass'
import 'vue-liquid-glass/style.css'

const app = createApp(App)
app.use(GlassLiquidPlugin, {
  snapshotRoot: () => document.querySelector('#glass-background'),
})
app.mount('#app')
```

组件也可以单独传入 `:snapshot-root="bgRef"`；优先级为组件自身 > 全局插件 > 安全降级。`GlassTabs` 与 `GlassSelect` 同时支持 `v-model` 受控模式和 `:default-value` 非受控模式。

> 当前 npm 上的 `vue-liquid-glass` 包名已被其他包占用。本地打包、tarball 安装和消费项目验证均可执行；正式发布前需要确认 scope（例如 `@scope/vue-liquid-glass`）或新的包名，不能直接 `npm publish`。


## 目录

```
src/
├─ engine/                 # WebGL2 渲染引擎
│  ├─ core/                # Renderer、GlassSurface、调度器、纹理、几何、ShaderProgram
│  ├─ shaders/             # vertex.glsl / glass.frag.glsl / sdf / blur / refraction / lighting
│  ├─ physics/             # Spring、SpringSystem、Easing（Phase 5）
│  ├─ snapshot/            # DOM 快照、资源缓存、失效监听（Phase 4）
│  ├─ interaction/         # PointerTracker、DragController（Phase 5）
│  └─ materials/           # Clear / Frosted / Tinted 材质（Phase 3）
├─ components/             # 六个 Vue 组件 + shared 类型 + 统一导出（Phase 6）
├─ composables/            # useGlassSurface / usePointerGlow / usePressScale（Phase 6）
├─ design/sizes.ts         # 尺寸令牌的 TS 镜像（Shader 需要数值）
├─ styles/                 # tokens.css / global.css / playground.css
├─ playground/             # 背景场景、区块数据、引擎自检、物理实验台、六个真实 Demo
│  ├─ TuningPanel.vue      # Phase 7：Shader / Spring 全局参数面板
│  ├─ tuning.ts            # 全局调优状态（材质倍率 + 弹簧倍率）
│  └─ backdrop.ts          # 页面与 DemoStage 共用的背景 scene
└─ App.vue                 # Playground 页面
```

## 架构要点

1. 单一 WebGL2 上下文：整个页面只有一个 Renderer，所有玻璃表面注册到它上面，组件销毁时注销并释放资源。
2. 离屏渲染 + 局部呈现：Renderer 在离屏画布上绘制每个表面，再把该区域 drawImage 到表面自己的 2D Canvas。Canvas 绝对定位、pointer-events: none，不拦截交互，也不会在 DOM 层级上盖住文字与菜单。
3. DOM 快照：WebGL 读不到页面像素，因此用 Canvas2D 把 `snapshotRoot` 指定的 DOM 子树画成纹理。只采集表面外扩 padding（Playground 取 28px）的局部区域，结构/尺寸变化通过 MutationObserver、ResizeObserver 失效缓存，滚动与窗口变化同样触发重拍；失效时只处理视口内表面，重新进入视口再补拍。
4. 折射：片元着色器中用圆角矩形 SDF 求法线，边缘按带状位移弯曲 UV 采样背景，并做轻微色散；磨砂用 mipmap LOD 采样而不是每像素多次高斯。
5. 弹簧：阻尼弹簧解析解，统一 SpringSystem 驱动缩放、位移、宽高、圆角、折射与高光强度；prefers-reduced-motion 时直接落到目标值。
6. 按需 RAF：有动画、指针变化或背景失效才启动；全部静止后停止，离屏表面不绘制。
7. 观察器共享：Renderer 只维护一个 ResizeObserver 与一个 IntersectionObserver，服务全部表面，避免 60+ 组件各自创建观察器。
8. 降级：WebGL2 不可用或 Context Lost 时，组件切换到 CSS 降级外观，交互逻辑不变。

## Renderer 已实现能力（Phase 2）

- 单例共享 WebGL2 上下文，离屏画布只在表面尺寸增长时扩容，不随窗口缩放重建。
- 每个表面独立 2D 呈现画布，Canvas 绝对定位、`pointer-events: none`，DOM 层级与事件不受影响。
- `viewport + scissor` 把表面渲染到离屏画布顶部，再按设备像素复制回表面画布。
- DPR 上限 2，纹理与呈现画布按实际像素尺寸分配。
- 脏标记驱动 RAF：无脏表面即停止，FPS 空闲时为 0；`dt` 上限 50ms。
- 监听 `webglcontextlost` / `webglcontextrestored`：丢失时全量降级，恢复时重建 Program、几何、纹理并重新上传。
- 组件注销时删除纹理、断开观察器并清空呈现画布。
- 着色器编译失败时明确降级，不保留半可用状态。

## Shader 系统（Phase 3）

主着色器 `shaders/glass.frag.glsl` 通过 `compose.ts` 递归展开 `#include`，把 `sdf / blur / refraction / lighting` 四个库拼进同一份 GLSL，编译期即可发现缺失或循环依赖。

- 形状：主体为圆角矩形 SDF，可与液滴用 `smin` 平滑并集；主体位置、半宽、半高由 `uBody` 控制，液滴由 `uDroplet` 控制，组件可据此把主体收窄、让液滴溢出。
- 折射：中心差分求 SDF 梯度作为边缘法线，按 `1 - sqrt((2-t)t)` 曲线在折射带内向外偏移采样；RGB 通道偏移量 1.0 / 0.96 / 0.92，边缘出现 1px 量级色散。折射带宽由 Renderer 按控件高度换算（`height × 0.16`，5–28px）。
- 磨砂：不在片元里做多次高斯，而是上传纹理时按需 `generateMipmap`，用 `textureLod` 一级采样完成模糊；`uBlurLod = log2(blur × snapshotDpr)`，封顶 5。Clear / Tinted 等 blur ≤ 0.4 的材质不建 mipmap，减少纹理上传成本。
- 光照：Schlick Fresnel、固定左上光源的 Blinn-Phong、指针高斯光斑、方向性 Rim 与 1px 边缘线；所有高光都乘 `bend` 限制在边缘带，中心保持通透。
- 材质：`materials/` 提供 Clear / Frosted / Tinted 三套预设，字段包含 refraction、blur、tint、opacity、frost、rimIntensity、specularIntensity、fresnelIntensity、fresnelPower、borderAlpha、borderWidth。`createMaterial(kind, overrides)` 复制预设，避免运行时调参污染共享对象。
- 纹理留白：纹理是「表面 + texturePadding」而不是表面本身。`uTexTransform` 完成 surfaceUv → textureUv 映射，默认 padding 为 0。Phase 4 的快照必须按 `surface.texturePadding` 扩边，否则边缘折射会采到纹理边界。
- 自检面板（EngineProbe）已升级为 Shader Lab：Clear/Frosted/Tinted 切换、Refraction/Blur/Fresnel/Specular/Rim/Tint 滑杆、指针光斑、液滴融合开关，全部直接改 GlassSurface 材质字段。

## DOM Snapshot（Phase 4）

`engine/snapshot/` 是一个「忠实但不完整」的 DOM → Canvas2D 栅格化器，按视口坐标绘制表面 + padding 的局部区域：

- 形状与背景：纯色、`linear-gradient` / `radial-gradient`（多层、角度、圆心、closest/farthest、颜色停靠点）、`background-image: url(...)`（按 cover 绘制）、圆角、四边同宽实线边框。
- 内容：文本节点用 `Range.getClientRects()` 拿到每个词/汉字的真实矩形后逐个绘制（换行、对齐交给浏览器）；一个词跨行时按字符拆 Range，逐字落到对应矩形，不会把整段文字重复绘制；`letter-spacing` 非 0 时走逐字符定位。HTML 图片按 object-fit（fill/cover/contain）绘制，`<canvas>` 直接 drawImage，内联 `<svg>` 序列化为 data URL 后整体绘制。
- 排除：`data-glass-ignore` 子树、`data-glass-surface` 呈现 Canvas、Renderer 当前表面宿主和插件 `exclude` 规则都不会进入背景纹理，避免玻璃采样自身形成递归反馈。
- 透明度：按祖先 `opacity` 连乘；嵌套重叠区域是近似值。
- 异步资源：图片与 SVG 解码完成前先跳过，加载完成后调用 `onAssetsReady` 触发重新快照。跨域图片先做 1x1 可读性探测，不可读则跳过，避免整张纹理被污染。
- 失效：`MutationObserver`（子树结构/属性/文本）、`ResizeObserver`（根 + 后代，引用计数）、`document` 的 scroll（capture）、窗口与 visualViewport resize、`document.fonts.ready`。同一根被多个表面共享时只注册一组观察器。
- 接入：`registerSurface({ snapshotRoot })` 后 Renderer 自动采集；`GlassSurface.setSnapshotRoot()` 可运行时切换；`Renderer.invalidateSnapshots()` 用于强制重拍。表面自身不在 snapshotRoot 内，因此尺寸变化由 Renderer 的 measure 主动标脏；Phase 5/6 的拖拽、位移动画需要每帧调用 `markSnapshotDirty()`。

明确不支持（跳过并输出一次警告）：rotate/scale/skew 变换（translate 由视口矩形天然包含）、filter、mask、mix-blend-mode、box-shadow、conic-gradient、伪元素、background-position/repeat 的精细语义、z-index 堆叠上下文（按文档顺序绘制）。视频和 iframe 不进入快照。

## 物理与交互（Phase 5）

`engine/physics/` 与 `engine/interaction/` 不依赖 WebGL，可单独用于普通 Vue 组件。

- `Spring`：单值阻尼弹簧，使用解析解而非逐帧积分。欠阻尼、临界阻尼、过阻尼三种情况分别计算；运动途中改目标时从当前位置与速度重新起算，轨迹连续。`restDelta` / `restSpeed` 控制吸附阈值，避免无限微振。
- `SpringSystem`：所有弹簧共享一个 RAF，有运动才排帧，全部吸附后自动停止；`bind(spring, listener)` 返回 `setTarget / snapTo / dispose`。检测到 `prefers-reduced-motion: reduce` 时 `setTarget` 直接落到目标，不产生中间帧。
- `PointerTracker`：单例，按元素 attach；把高频 `pointermove` 合并到一帧一次，坐标以元素中心为原点、Y 轴向下（与 Shader 内部坐标一致），并给出 CSS px/s 速度。视觉更新与事件频率解耦。
- `DragController`：只做手势状态机——指针捕获、4px 阈值、轴向与边界限制、速度采样、松手/取消回调。位移如何回弹、是否提交由调用方决定，Phase 6 的 `GlassSlideToConfirm` 直接复用。
- 实验台（PhysicsLab）：拖拽期间 puck 与指针 1:1 跟随（弹簧不介入，避免“不跟手”），松手时把拖拽速度注入弹簧形成回弹；悬停与按压分别驱动半径和折射；位移期间每帧 `markSnapshotDirty()`，保证玻璃内的背景跟随新位置。面板底部实时显示位移、速度、半径、折射与指针速度。

已知边界：弹簧的吸附阈值是绝对值，不同量纲（px、0–1 比例）需要分别设置；拖拽目前只做单指针与单一轴向组合，缩放/旋转手势不在本期范围。

## 组件（Phase 6）

六个组件都以「真实宿主元素 + 绝对定位透明 Canvas」构成：文字、图标与菜单仍是普通 DOM，位于 Canvas 之上；交互由原生 button / div 承担，不需要在 Canvas 里做命中测试。组件不直接操作 Renderer，统一通过 `useGlassSurface` 注册/注销、更新尺寸与材质、在 Context Lost 时切到 CSS 降级。

```ts
import { GlassComponents } from '@/components'
app.use(GlassComponents) // 可选：全局注册六个组件
```

| 组件 | 主要 Props | Emits / Slots |
|---|---|---|
| `GlassButton` | `size` `material` `snapshotRoot` `radius` `disabled` `loading` | `default` / `icon` |
| `GlassActionButton` | 同上（除 loading）+ `action: () => Promise<unknown>` | `click` `success` `error`；`default` / `icon` |
| `GlassTabs` | `items` `v-model` `size` `material` `snapshotRoot` `disabled` `orientation` | `update:modelValue` `change` |
| `GlassSlideToConfirm` | `label` `confirmLabel` `size` `material` `snapshotRoot` `disabled` | `confirm` |
| `GlassCard` | `size` `material`(默认 `frosted`) `snapshotRoot` `radius` | `default` / `header` |
| `GlassSelect` | `options` `v-model` `placeholder` `size` `material` `snapshotRoot` `disabled` | `update:modelValue` `change` `openChange` |

六个组件还接受 `materialTuning`（倍率）与 `motion`（刚度/阻尼倍率），仅用于 Playground 全局调参：`GlassButton` / `GlassActionButton` / `GlassTabs` / `GlassSlideToConfirm` / `GlassSelect` 支持 `motion`，`GlassCard` 只使用 `materialTuning`。

- 六个组件均支持四档尺寸（mini / small / medium / large），默认 medium；圆角、字号、内边距与图标尺寸都取自 `design/sizes.ts` 和 CSS 令牌。
- `snapshotRoot` 接受 `HTMLElement | (() => HTMLElement | null) | null`。Playground 传 getter，因为父舞台的 ref 往往晚于子组件挂载；`useGlassSurface` 在 `nextTick` 后解析。
- 指针高光由 `usePointerGlow` 接到单例 `PointerTracker`；按钮按压由 `usePressScale` 只改 `transform: scale()`，不改变布局尺寸，避免触发重排。
- `GlassActionButton` 的状态机为 `idle → pending → success / error → idle`：pending 锁定重复点击，成功 1200ms、失败 1600ms 后复位；液滴半径按高度 clamp，按下时向主体靠拢，由 Shader 的平滑并集融合。
- `GlassTabs` 的容器与 Lens 是两个注册表面；Lens 用 tinted 材质并降低 opacity，x / width 由两条弹簧驱动，键盘支持方向键、Home、End。
- `GlassSlideToConfirm` 复用 `DragController`：拖拽期间 `snapTo` 1:1 跟随，松手未过 82% 阈值时回弹并注入速度；确认后 1000ms（mini）/ 1250ms 复位。
- `GlassSelect` 用单个加高宿主：收起时 SDF 主体只有触发器高度，展开时主体顶部固定、半高向下增长，形成连续玻璃；支持点击外部、Escape、方向键与 Enter 选择。宿主本身保持触发器高度，不占布局，列表以浮层覆盖下方内容；`openChange` 让父组件在展开时为浮层预留空间。
- 组件样式不依赖 Playground；Playground 的 `DemoStage` 只负责提供真实 DOM 背景并把 `snapshotRoot` getter 传给 Demo。

## Playground 完整展示（Phase 7）

- 每个组件都展示 mini / small / medium / large 四档尺寸：Button 额外展示 clear / tinted / icon / disabled / loading / focus；Action Button 展示默认、真实异步 pending、success、error；Tabs 展示 3/6 个选项、横向与纵向；Slide 展示拖动、回弹与确认；Card 展示 clear / frosted / tinted 与四档尺寸；Select 展示默认、展开、2/7 个选项、禁用与键盘路径。
- `TuningPanel` 的八个滑杆直接进入引擎：Refraction、Blur、Fresnel、Specular、Rim、Tint Opacity 通过 `GlassMaterialTuning` 叠乘在材质预设上，Blur 是额外像素；Spring Stiffness / Damping 通过 `Spring.setTuning()` 运行时重建解析解，并保留当前位移与速度，避免拖滑杆跳变。
- 全局参数使用「倍率/增量」而非绝对值，Clear / Frosted / Tinted 的预设差异不会被调成同一种外观；Reset 恢复默认。
- 页面背景与所有 `DemoStage` 共用 `backdrop.ts` 中的 `scene`：切换背景会改变舞台的 `style` 属性，`SnapshotManager` 的 MutationObserver 收到变化后重建纹理，玻璃折射的是当前背景而不是初始截图。
- 响应式：1440px 下四档尺寸并排展示，390px 下 Demo 宽度收窄、卡片单列、参数面板单列，页面无横向溢出；顶栏继续显示 WebGL2 状态、表面数量、FPS 与 DPR。

## Phase 8：校验与性能优化

- 渲染器改为共享 `ResizeObserver` / `IntersectionObserver`，61 个表面从 122 个观察器降到 2 个；尺寸回调只更新真实变化的表面。
- 快照失效只标脏视口内表面；离屏表面保留旧纹理，进入视口（含 80px 预取边距）时强制重拍，避免滚动/背景变化时对整页 61 个表面做无效栅格化。
- 滚动期间快照降到 1x 重拍，停止 140ms 后统一恢复完整 DPR；`uBlurLod` 同步按快照 DPR 计算，滚动时磨砂强度不漂移。静态画面仍为完整 DPR。
- 仅 `blur > 0.4` 的材质生成 mipmap，Clear / Tinted 改用 `LINEAR` 采样，减少每帧 `texImage2D` 后的 mipmap 构建。
- 校验：`npm run type-check`、`npm run build` 通过；`npm audit --omit=dev`（npmjs registry）0 vulnerabilities。
- 运行期：1440×1000 DPR2 下 61 surfaces、0 fallback、0 console error、FPS 0（空闲停帧）；390×844 DPR2 无横向溢出，滚动停止后快照恢复清晰。
- 性能采样：1440×1000 DPR2、61 surfaces、10px/帧慢速滚动，RTX 5060 Ti 下平均 8.1ms、p95 12ms、无 long task（同条件基线平均 13.5ms）；SwiftShader 受主机负载影响波动较大，只作为低端路径的功能回归，不作为固定帧率承诺。

## 阶段状态

| Phase | 内容 | 状态 |
|---|---|---|
| 1 | 项目初始化、设计令牌、Playground 骨架 | 完成 |
| 2 | WebGL2 Renderer（共享上下文、局部呈现、Context Lost） | 完成 |
| 3 | Shader 系统（SDF/折射/Fresnel/材质/液滴） | 完成 |
| 4 | DOM Snapshot | 完成 |
| 5 | 物理与交互引擎 | 完成 |
| 6 | 六个 Vue 组件与 Playground 演示 | 完成 |
| 7 | Playground 完整展示与参数面板 | 完成 |
| 8 | 校验与性能优化 | 完成 |

## 许可与致谢

本项目为独立实现，未复制参考项目的源代码。

技术原理参考：bilalgursen/liquid-glass（MIT License），包括单一共享上下文、局部画布呈现、DOM 快照纹理、SDF 透镜与弹簧驱动等思路。
