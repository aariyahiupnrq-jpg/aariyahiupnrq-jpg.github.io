/**
 * AvatarFollow — 鼠标跟随转头头像（帧图引擎）
 * ============================================================
 * 原理：把一段「环绕扫描」视频（正脸→右→右上→上→左上→左→左下→下）
 * 预抽成帧图，再补一条「下→右」回程弧线视频补上下半区缺失的过渡。
 * 页面只用一个 <img> 在预加载并预解码的帧之间换图，播放头沿一个
 * 312 步的虚拟帧环平滑趋近目标。不要用 Canvas 绘制、不要用视频
 * 拖进度（scrub）——两者在部分 WebView 客户端里会直接转不动，
 * 单 img 换帧是实测唯一稳妥的方案。
 *
 * 用法：
 *   const avatar = new AvatarFollow(document.getElementById('avatarImg'), {
 *     mainPattern: 'frames/main/f{n}.webp',  // {n} = 000..216
 *     arcPattern:  'frames/arc/a{n}.webp',   // {n} = 000..047
 *   });
 * img 元素需要 object-fit: cover；引擎按渲染几何实时计算鼻尖位置，
 * 所以头像放在页面任何位置、任何尺寸（首屏大图 / 左上角小圆头像）
 * 都能正确判定方向。建议给 img 或其容器加 pointer-events: none。
 */
'use strict';

const CYCLE = 312;              // 虚拟帧环总步数（按原始 24fps 素材标定）
const DOWN = 216;               // 「下」锚点（= 主帧 f216 = 弧线 a000）
const ARC_END = 264;            // 弧线终点（显示主帧 f048「右」）
// 九方向满偏锚点（环坐标）。右下 = 弧线 a016（DOWN + 16）。
const ANCHORS = { centre: 0, right: 48, upRight: 72, up: 120, upLeft: 150, left: 180, downLeft: 204, down: 216, downRight: 232 };

// 环坐标 -> 实际帧文件序号。217..263 是弧线 a001..a047；
// 265..311 是主帧 f047..f001 的倒序（下降腿，与 1..47 显示同一批图）。
function frameFile(pos) {
  pos = ((Math.round(pos) % CYCLE) + CYCLE) % CYCLE;
  if (pos <= DOWN) return { set: 'main', idx: pos };
  if (pos < ARC_END) return { set: 'arc', idx: pos - DOWN };
  if (pos === ARC_END) return { set: 'main', idx: 48 };
  return { set: 'main', idx: CYCLE - pos };
}
// 显示同一张图的孪生环坐标（f001..f048 与下降腿 311..264 互为孪生）。
function twinOf(pos) {
  pos = ((pos % CYCLE) + CYCLE) % CYCLE;
  if (pos >= 1 && pos <= 48) return CYCLE - pos;
  if (pos >= ARC_END && pos <= CYCLE - 1) return CYCLE - pos;
  return null;
}
const ringDist = (a, b) => { const d = Math.abs(a - b) % CYCLE; return Math.min(d, CYCLE - d); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/**
 * 满偏目标（环坐标）随角度的连续曲线。
 * deg: 0=右, 90=上, ±180=左, -90=下（屏幕 y 向下，已取反）。
 * 上半圆沿主扫描插值；下半圆的右下→右一段走弧线坐标（232→264），
 * 与上半圆在 0° 处显示同一帧（f048），坐标不同但画面相同。
 */
function fullTarget(deg) {
  const A = deg >= 0
    ? [[0, 48], [45, 72], [90, 120], [135, 150], [180, 180]]
    : [[0, 264], [-45, 232], [-90, 216], [-135, 204], [-180, 180]];
  for (let i = 0; i < A.length - 1; i++) {
    const [d1, v1] = A[i], [d2, v2] = A[i + 1];
    if ((deg >= d1 && deg <= d2) || (deg <= d1 && deg >= d2)) {
      return v1 + (v2 - v1) * ((deg - d1) / (d2 - d1 || 1));
    }
  }
  return 180;
}
/** 扇区起点：偏离量在「本方向自己的帧段」内计量，而不是从正脸起算。
 *  否则小幅左偏会落到扫描开头的右转帧上（方向反了）。 */
function sectorStart(deg) {
  if (deg >= 0) {
    if (deg <= 45) return 0;            // 右：起点是正脸
    if (deg <= 90) return 72;           // 右上
    if (deg <= 135) return 120;         // 上
    return 150;                         // 左上
  }
  if (deg >= -45) return DOWN;          // 右下象限：起点是「下」（弧线坐标）
  if (deg >= -90) return 204;           // 下
  if (deg >= -135) return 180;          // 左下
  return 150;                           // 左
}
/** 单个扇区的目标（未混合）。注意 ±180 两侧都收敛到左（112），天然连续。 */
function sectorTarget(deg, mag) {
  const full = fullTarget(deg);
  const start = sectorStart(deg);
  return start + mag * (full - start);
}
/**
 * 最终目标：每个扇区边界（±22.5° 的奇数倍）两侧 ±15° 内，
 * 把相邻扇区的公式按 smoothstep 混合——否则半偏时跨界会跳变十几帧。
 * 混合前把邻扇区结果 unwrap 到与本扇区结果相差 ≤ CYCLE/2 的等价编号，
 * 保证混合的是「显示上接近的姿势」而不是数字接近。
 */
function targetForBlend(deg, mag) {
  let result = sectorTarget(deg, mag);
  const edges = [22.5, 67.5, 112.5, 157.5, -22.5, -67.5, -112.5, -157.5];
  for (const e of edges) {
    const off = deg - e;                       // 距边界的带符号距离
    if (Math.abs(off) >= 15 || off === 0) continue;
    const mirrorDeg = e - off;                 // 边界另一侧的镜像角度
    let other = sectorTarget(mirrorDeg, mag);
    // unwrap：把 other 平移到与 result 显示距离最近的等价编号再混合
    while (other - result > CYCLE / 2) other -= CYCLE;
    while (result - other > CYCLE / 2) other += CYCLE;
    const w = smooth((off + 15) / 30);         // 0(本侧深处) -> 1(另一侧深处)
    result = result * (1 - w) + other * w;
  }
  return result;
}

class AvatarFollow {
  /**
   * @param {HTMLImageElement} img  显示头像的 img（object-fit: cover）
   * @param {object} opts
   *   mainPattern / arcPattern: 帧图路径模板，{n} 会替换成 3 位序号
   *   mainCount=217, arcCount=48: 帧数
   *   nose={x:0.503,y:0.514}: 鼻尖在源帧中的分数位置（换素材必须重测）
   *   srcW=880, srcH=496: 源帧像素尺寸
   *   objectPosition={x:0.5,y:0.18}: 与 CSS 的 object-position 保持一致
   *   deadZone=24: 鼻尖周围死区(px)
   *   reach=null: 满偏距离(px)，null = min(200, 视口短边*0.2)
   *     —— 小头像（如角落 72px）建议显式给小一点，如 140。
   */
  constructor(img, opts = {}) {
    this.img = img;
    this.mainPattern = opts.mainPattern;
    this.arcPattern = opts.arcPattern;
    this.mainCount = opts.mainCount ?? 217;
    this.arcCount = opts.arcCount ?? 48;
    this.noseFrac = opts.nose || { x: 0.503, y: 0.514 };
    this.srcW = opts.srcW ?? 340;
    this.srcH = opts.srcH ?? 340;
    this.objPos = opts.objectPosition || { x: 0.5, y: 0.18 };
    this.deadZone = opts.deadZone ?? 24;
    this.reachOpt = opts.reach ?? null;

    this.pos = 0;            // 播放头（浮点环坐标）
    this.targetPos = 0;      // setTarget 选定的目标（与 pos 同一等价系）
    this.targetFrame = 0;    // 目标显示帧的环坐标（0..194）
    this.shownPos = -1;
    this.lastChosen = null;  // 路线防抖：上次选定的代表值
    this.frames = { main: [], arc: [] };
    this.ready = false;
    this.visible = true;     // IntersectionObserver 结果
    this.paused = document.hidden;
    this._raf = 0;
    this._lastTick = 0;
    this._lastX = NaN;
    this._lastY = NaN;

    this._tick = this._tick.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);

    this._preload();
    this._bind();
    this._observe();
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  _url(pattern, i) { return pattern.replace('{n}', String(i).padStart(3, '0')); }

  async _preload() {
    const load = (pattern, count, arr) => Promise.all(
      Array.from({ length: count }, (_, i) => new Promise(res => {
        const im = new Image();
        if ('fetchPriority' in im) im.fetchPriority = 'low';
        im.src = this._url(pattern, i);
        arr[i] = im;
        // 预解码：换帧时不再等解码，快甩也不卡
        (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).finally(res);
      })));
    await Promise.all([
      load(this.mainPattern, this.mainCount, this.frames.main),
      load(this.arcPattern, this.arcCount, this.frames.arc),
    ]);
    this.ready = true;
    this._show(0);
    this._syncLoop();
  }

  _bind() {
    const onMove = e => {
      const p = e.touches ? e.touches[0] : e;
      if (!p) return;
      // 同一个触摸动作常会同时触发 pointermove 与 touchmove，去重即可。
      if (p.clientX === this._lastX && p.clientY === this._lastY) return;
      this._lastX = p.clientX;
      this._lastY = p.clientY;
      this._steer(p.clientX, p.clientY);
    };
    if ('PointerEvent' in window) window.addEventListener('pointermove', onMove, { passive: true });
    else window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: true });
  }

  /** 头像离开视口或页面进入后台时停掉帧循环；回来时再按当前目标继续。 */
  _observe() {
    if (!('IntersectionObserver' in window)) return;
    this._io = new IntersectionObserver(entries => {
      this.visible = entries.some(entry => entry.isIntersecting);
      if (this.visible) this._syncLoop();
      else this._stopLoop();
    }, { rootMargin: '120px' });
    this._io.observe(this.img);
  }

  _onVisibilityChange() {
    this.paused = document.hidden;
    if (this.paused) this._stopLoop();
    else this._syncLoop();
  }

  /** 鼻尖在屏幕上的真实坐标：由 img 的渲染框 + object-fit: cover 几何算出。
   *  这一步是关键——写死百分比会在裁切比例变化时偏掉（实测偏过 ~11px，
   *  鼠标在鼻子左边会被误判成右）。resize / 滚动后自动重算。 */
  nosePoint() {
    const r = this.img.getBoundingClientRect();
    const scale = Math.max(r.width / this.srcW, r.height / this.srcH);
    const rw = this.srcW * scale, rh = this.srcH * scale;
    const ox = (r.width - rw) * this.objPos.x;
    const oy = (r.height - rh) * this.objPos.y;
    return { x: r.left + ox + this.noseFrac.x * rw, y: r.top + oy + this.noseFrac.y * rh };
  }

  _steer(cx, cy) {
    const n = this.nosePoint();
    const dx = cx - n.x, dy = cy - n.y;
    const len = Math.hypot(dx, dy);
    const reach = this.reachOpt ?? Math.min(200, Math.min(innerWidth, innerHeight) * 0.2);
    if (len <= this.deadZone) { this._setTarget(0); return; }
    const mag = clamp((len - this.deadZone) / Math.max(1, reach - this.deadZone), 0, 1);
    const deg = Math.atan2(-dy, dx) * 180 / Math.PI;
    this._setTarget(targetForBlend(deg, mag));
  }

  /**
   * 路线决策（全局统一规则）：把目标的所有等价编号（含孪生腿）都列为候选，
   * 按「与当前显示姿势的环距离」打分择近；带 10 步防抖，相邻两次移动
   * 不会在两条近似路线间翻转。播放头若正站在双显帧上，可先静默换到
   * 显示同一帧的孪生编号（零视觉变化），再沿最短路线出发。
   * —— 早期版本在这里用了四五个互不对齐的硬门槛，是「某个位置上下滑就跳」
   *    的根源，切勿再引入阈值门控。
   */
  _setTarget(rawTarget) {
    const t = ((rawTarget % CYCLE) + CYCLE) % CYCLE;
    this.targetFrame = t;
    const cur = ((this.pos % CYCLE) + CYCLE) % CYCLE;
    const candidates = new Set();
    for (const base of [t, twinOf(t)]) {
      if (base == null) continue;
      for (let k = -1; k <= 1; k++) candidates.add(base + k * CYCLE);
    }
    // 播放头参考点：当前位置，及其孪生编号（静默换腿的起步点）
    const starts = [this.pos];
    const tw = twinOf(Math.round(cur));
    if (tw != null) {
      const shift = tw - Math.round(cur);
      starts.push(this.pos + shift);
    }
    let best = null;
    for (const s of starts) {
      for (const c of candidates) {
        const score = Math.abs(c - s);
        if (!best || score < best.score) best = { score, start: s, dest: c };
      }
    }
    // 防抖：与上次选定路线相差 ≤16 步时保持原代表系，避免来回翻转
    if (this.lastChosen != null) {
      for (const s of starts) {
        for (const c of candidates) {
          if (Math.abs(c - this.lastChosen) <= 16 && Math.abs(c - s) <= best.score + 16) {
            best = { score: Math.abs(c - s), start: s, dest: c };
          }
        }
      }
    }
    if (best.start !== this.pos) this.pos = best.start;  // 静默换腿（显示帧不变）
    this.targetPos = best.dest;
    this.lastChosen = best.dest;
    this._syncLoop();
  }

  /** 公开的回正入口，供页面层在离场、失焦或空闲时调用。 */
  recenter() {
    this._setTarget(0);
  }

  _syncLoop() {
    if (this._raf || !this.ready || this.paused || !this.visible || document.hidden) return;
    if (Math.abs(this.targetPos - this.pos) <= 0.01) return;
    this._lastTick = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }

  _stopLoop() {
    if (!this._raf) return;
    cancelAnimationFrame(this._raf);
    this._raf = 0;
  }

  _tick(now) {
    this._raf = 0;
    if (this.paused || !this.visible || document.hidden) return;
    const dt = clamp((now - this._lastTick) / 1000, 0.008, 0.05);
    this._lastTick = now;
    const delta = this.targetPos - this.pos;
    if (Math.abs(delta) > 0.01) {
      // 帧率无关的临界阻尼追赶：60Hz/120Hz 下手感一致，且限制单帧最大跳幅。
      // 90ms 阻尼与参考站一致；480fps 上限约等于 60Hz 每拍最多 8 帧。
      const ease = 1 - Math.exp(-dt / 0.09);
      const cap = 480 * dt;
      const step = clamp(delta * ease, -cap, cap);
      this.pos += step;
      if (Math.abs(this.targetPos - this.pos) < 0.35) this.pos = this.targetPos;
      this._show(this.pos);
    }
    this._syncLoop();
  }

  _show(pos) {
    let p = ((Math.round(pos) % CYCLE) + CYCLE) % CYCLE;
    // 接缝守卫：目标不是正脸时，跨 0/312 接缝的那一拍不显示正脸帧
    if (p === 0 && Math.round(this.targetFrame) !== 0) {
      const fromBelow = ((Math.round(this.shownPos) % CYCLE) + CYCLE) % CYCLE > CYCLE / 2;
      p = fromBelow ? CYCLE - 1 : 1;
    }
    if (p === this.shownPos) return;
    this.shownPos = p;
    const f = frameFile(p);
    const im = this.frames[f.set][f.idx];
    if (im && im.src !== this.img.src) this.img.src = im.src;
  }
}

window.AvatarFollow = AvatarFollow;
