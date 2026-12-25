# 林一的数字手记 · 个人网站模板

一个借鉴 `antonailog.com` 信息架构的个人品牌站示例：单页首页 + 文章详情页，纯 HTML/CSS/JS，零依赖。

## 本地预览

在项目目录运行：

```bash
python3 -m http.server 4173
```

打开 <http://localhost:4173>。

## 文件说明

| 文件 | 用途 |
| --- | --- |
| `index.html` | 首页结构、文案、项目与文章索引 |
| `article.html` | 文章详情页示例 |
| `styles.css` | 全部视觉样式、深色模式、响应式布局 |
| `app.js` | 主题切换、滚动动效、数字增长、项目轮播、工具切换 |
| `avatar-follow.js` | 单 `<img>` 换帧头像引擎，负责方向判定、预加载和帧环过渡 |
| `avatar-look.js` | 本项目的头像初始化、空闲回正与触屏释放回正 |
| `assets/avatar-follow/` | 217 张主扫描帧、48 张回程弧线帧与首屏海报 |
| `rss.xml` | RSS 订阅示例 |
| `sitemap.xml` | 搜索引擎站点地图 |
| `robots.txt` | 爬虫规则 |
| `BUILD-PLAN.md` | 从 0 到上线时的完整操作清单 |
| `reference/` | 目标网站截图，仅作设计参考，不参与部署 |

## 先替换这 6 处

1. `index.html` 里的「林一 / YI LIN / 林一的数字手记」。
2. 首屏简介、标签、头像占位（`.avatar`）。
3. 社交链接：GitHub、X、邮箱、RSS。
4. `#projects` 里的项目卡片与数据。
5. `#writing` 里的文章标题、摘要、日期。
6. `styles.css` 顶部 `:root` 里的主色、纸张色和强调色。

## 头像跟随

头像不是用 CSS 3D 或视频拖进度实现的，而是预渲染帧：素材把「正脸 → 右 → 上 → 左 → 下」的环绕扫描从原始 24fps 视频抽成 217 张主帧，再补 48 张「下 → 右下 → 右」的回程弧线帧。页面只用一个 `<img>` 在已预加载、预解码的帧之间换图，因此不会出现视频解码卡顿或 Canvas 兼容问题。

- 引擎以鼻尖为原点计算鼠标角度，头像在任何尺寸、任何位置都能正确转头；
- 播放头沿 312 步虚拟帧环平滑趋近目标，快甩走近路，半偏时在扇区边界混合；
- 鼠标静止或离开页面 2.6 秒后回正；手机按住拖动才跟随，松手回正；
- 头像滚出视口或页面进入后台时暂停帧循环，回来自动继续；
- `prefers-reduced-motion` 下不启动引擎，只显示 `poster.webp`；
- 帧已裁成 `340×340`，项目中鼻尖参数为 `{ x: 0.4991, y: 0.5374 }`，`object-position: 50% 18%` 必须与引擎配置一致；缓动按时间计算，60Hz 与 120Hz 屏幕速度一致。

想调灵敏度和范围，改 `avatar-look.js` 里的 `deadZone`、`reach` 和 `IDLE_RESET_MS`。想换一套头像，按 `avatar-follow.js` 顶部说明准备同样的主扫描与回程弧线视频，重新抽帧、量鼻尖，并同步修改 `avatar-look.js` 里的 `nose`、`srcW`、`srcH` 与 `object-position`。素材的原始接入说明保留在本地 `reference/avatar-follow-kit/README.md`；那份说明对应压缩包原有的 15fps 帧，本项目已从原始视频按 24fps 重新抽帧，所以帧数与环坐标以当前代码为准。

## 部署

### 方式 A：Cloudflare Pages（推荐，免费）

1. 把项目推到 GitHub 仓库。
2. 在 Cloudflare Pages 新建项目并连接仓库。
3. Build command 留空，Output directory 填 `/`。
4. 绑定自己的域名，开启 HTTPS。

### 方式 B：Vercel

导入 GitHub 仓库，Framework Preset 选 `Other`，直接部署即可。

### 方式 C：GitHub Pages

在仓库 Settings > Pages 里选择 `Deploy from a branch`，分支选 `main`、目录选 `/ (root)`。

## 下一步

内容多起来以后，建议迁移到 **Astro + MDX**：

```bash
npm create astro@latest
```

把每次新增文章都写成 Markdown，自动生成列表、RSS 和详情页，比手改 HTML 更省心。具体迁移路线和内容清单见 `BUILD-PLAN.md`。

## 版权提醒

可以参考目标站的布局思路与交互，但不要直接复制它的头像、个人经历、项目素材、文章内容或品牌名称。当前模板里的「林一」和所有文案都是占位示例。
