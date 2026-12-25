// XDC1 4K difficulty -> dan, ported from TheBagelOfMan/Daniel (xdc1.cpp overall
// rating path + src/dan_scale.py). Skillsets/graph/rice omitted.
// xdc1Dan(notes): notes = [{k:0-3, h:head ms, t:tail ms or -1}] sorted by (h,k),
// rate already applied. Returns dan (4th=4 ... alpha=11 ... kappa=20), 0 if too few.
function xdc1Dan(notes) {
  const WINDOW_MS = 500, LN_TAP_MS = 80, GRID_MS = 25, DUP_MS = 10;
  const LN_W = 3.997, LN_X = 1.3275;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const zeros = n => new Array(n).fill(0);
  function hitWindowUnit() {
    const x = 0.3 * Math.sqrt((64.5 - Math.ceil(9.0 * 3.0)) / 500.0);
    return Math.min(x, 0.6 * (x - 0.09) + 0.09);
  }
  function firstNotBefore(a, v) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; }
  function firstAfter(a, v) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= v) lo = m + 1; else hi = m; } return lo; }
  const colCount = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1);

  function windowIntegral(x, f, window, span) {
    const n = x.length, out = zeros(n);
    if (span) span.fill(0);
    if (n < 2) return out;
    const F = zeros(n);
    for (let i = 1; i < n; i++) F[i] = F[i - 1] + f[i - 1] * (x[i] - x[i - 1]);
    let ca = 0, cb = 0;
    for (let i = 0; i < n; i++) {
      const a = clamp(x[i] - window, x[0], x[n - 1]);
      const b = clamp(x[i] + window, x[0], x[n - 1]);
      while (ca < n && x[ca] < a) ca++;
      while (cb < n && x[cb] < b) cb++;
      const ia = ca ? ca - 1 : 0, ib = cb ? cb - 1 : 0;
      out[i] = (F[ib] + f[ib] * (b - x[ib])) - (F[ia] + f[ia] * (a - x[ia]));
      if (span) span[i] = b - a;
    }
    return out;
  }
  function windowSum(x, f, window, scale) {
    const out = windowIntegral(x, f, window, null);
    for (let i = 0; i < out.length; i++) out[i] = scale * out[i];
    return out;
  }
  function windowAvg(x, f, window) {
    const span = zeros(x.length), out = windowIntegral(x, f, window, span);
    for (let i = 0; i < out.length; i++) out[i] = span[i] > 0 ? out[i] / span[i] : 0;
    return out;
  }
  function addSpan(f, grid, t0, t1, val) {
    if (grid.length < 2 || t1 <= t0) return;
    let q = firstAfter(grid, t0);
    if (q > 0) q--;
    for (; q + 1 < grid.length && grid[q] < t1; q++) {
      const lo = Math.max(t0, grid[q]), hi = Math.min(t1, grid[q + 1]);
      if (hi > lo) f[q] += val * (hi - lo) / (grid[q + 1] - grid[q]);
    }
  }

  // ---- technique strain ----
  const TECH_WINDOW_MS = 244.92, TECH_SCALE = 0.001;
  const MOTION_X_COEF = 0.39104, MOTION_W = 5.7561, MOTION_REPEAT_W = 0.55187, FINGER_MIX_P = 2.3762;
  const FLAM_MS = 11.247, FINGER_JACK_CRIT_MS = 218.21, JACK_FLOOR_MS = 35.809, MINIJACK_MS = 72.836;
  const LN_HOLD_OCC = 0.754, ALT_CRIT_MS = 21.197;
  const WRIST_W = 3.3377, WRIST_CHORD_W = 0.81919, WRIST_GAP_POW = 2.6413, WRIST_GAP_PIVOT_MS = 100.0;
  const STROKE_CAP_MS = 1000.0, STROKE_TIE_FRAC = 0.125;
  const CHORD_PHASE = 0.26009, ANCHOR_RUN_LO = 16.0, ANCHOR_RUN_HI = 48.0;
  const MANIP_TOL_MS = 76.009, MANIP_TOL_POW = 2.6, MANIP_WINDOW = 12, MANIP_PERIOD_MAX = 12;
  const MANIP_PERIOD_COST = 0.02, MANIP_PACE = 0.25, MANIP_PACE_FLOOR_MS = 4.0;
  const MANIP_FLAM_MS = 10.0, MANIP_CONS_LO = 0.15, MANIP_CONS_HI = 0.75, WRIST_BLEND_MS = 64.443;
  const JITTER_ONSET_MS = 95.0, JITTER_POW = 1.5, JITTER_REP_LO = 3.0, JITTER_REP_HI = 7.0;

  const softenGap = g => Math.sqrt(g * g + FLAM_MS * FLAM_MS);
  function gapRate(deltaMs, xTerm) {
    const d = 0.001 * deltaMs;
    return d > 0 ? (1.0 / d) * (1.0 / (d + xTerm)) : 0.0;
  }
  const techSum = (grid, f) => windowSum(grid, f, TECH_WINDOW_MS, TECH_SCALE);
  function smoothstep01(u) { u = clamp(u, 0, 1); return u * u * (3.0 - 2.0 * u); }

  function minijackGaps(t) {
    const g = [];
    for (let i = 0; i + 1 < t.length; i++) g.push(t[i + 1] - t[i]);
    const out = g.slice();
    for (let i = 0; i < g.length; i++) {
      if (g[i] >= MINIJACK_MS) continue;
      const before = i > 0 ? Math.max(0.5 * (g[i - 1] - g[i]), 0.0) : MINIJACK_MS;
      const after = i + 1 < g.length ? Math.max(0.5 * (g[i + 1] - g[i]), 0.0) : MINIJACK_MS;
      out[i] = Math.min(g[i] + before + after, MINIJACK_MS);
    }
    return out;
  }

  // hand notes: {t, f, tail}
  function repeatCost(v, grid) {
    const ft = [[], []];
    for (const n of v) ft[n.f].push(n.t);
    const sg = [minijackGaps(ft[0]), minijackGaps(ft[1])];
    const idx = [0, 0], last = [-1.0, -1.0], freeAt = [0.0, 0.0];
    const rate = zeros(grid.length);
    for (const n of v) {
      const l = last[n.f];
      if (l >= 0.0 && n.t > l) {
        const raw = sg[n.f][idx[n.f] - 1];
        const gap = softenGap(raw - Math.min(LN_HOLD_OCC * freeAt[n.f], raw - 1.0));
        const c = FINGER_JACK_CRIT_MS / Math.sqrt(gap * gap + JACK_FLOOR_MS * JACK_FLOOR_MS);
        const pen = c * c;
        addSpan(rate, grid, l, n.t, (1.0 + pen) * gapRate(gap, 0.0) * raw / (n.t - l));
      }
      idx[n.f]++;
      last[n.f] = n.t;
      freeAt[n.f] = n.tail >= n.t ? Math.max(n.tail - n.t - LN_TAP_MS, 0.0) : 0.0;
    }
    return techSum(grid, rate);
  }

  function motionCost(x, v, grid) {
    const t = [], m = [];
    for (const n of v) {
      if (t.length && t[t.length - 1] === n.t) { m[m.length - 1] |= 1 << n.f; continue; }
      t.push(n.t); m.push(1 << n.f);
    }
    const xt = MOTION_X_COEF * Math.pow(x, 0.25);
    const rate = zeros(grid.length);
    for (let i = 0; i + 1 < t.length; i++) {
      const gap = softenGap(t[i + 1] - t[i]);
      const w = m[i + 1] === 3 ? 1.0
        : (m[i + 1] & m[i]) !== 0 ? MOTION_REPEAT_W
        : 1.0 + (ALT_CRIT_MS / gap) * (ALT_CRIT_MS / gap);
      addSpan(rate, grid, t[i], t[i + 1], w * gapRate(gap, xt));
    }
    return techSum(grid, rate);
  }

  function fingerMix(J, S) {
    const a = J, b = MOTION_W * S, hi = Math.max(a, b);
    if (hi <= 0.0) return 0.0;
    return hi * Math.pow(1.0 + Math.pow(Math.min(a, b) / hi, FINGER_MIX_P), 1.0 / FINGER_MIX_P);
  }

  function groupStrokes(v) {
    const s = { t: [], width: [], size: [], mask: [], lead: [], first: [] };
    const ft = [[], []];
    for (let i = 0; i < v.length; i++) {
      const chord = (i > 0 && v[i - 1].t === v[i].t) || (i + 1 < v.length && v[i + 1].t === v[i].t);
      if (!chord) ft[v[i].f].push(v[i].t);
    }
    for (let i = 0; i < v.length;) {
      let j = i + 1;
      if (j < v.length && v[j].f !== v[i].f && v[j].t - v[i].t <= STROKE_CAP_MS &&
          !(j + 1 < v.length && v[j + 1].f === v[i].f &&
            v[j + 1].t - v[j].t < (v[j].t - v[i].t) * (1.0 - STROKE_TIE_FRAC)))
        j++;
      s.t.push(0.5 * (v[i].t + v[j - 1].t));
      let w = v[j - 1].t - v[i].t;
      if (j - i === 1) {
        const o = ft[1 - v[i].f];
        let d = STROKE_CAP_MS;
        const q = firstNotBefore(o, v[i].t);
        if (q < o.length) d = Math.min(d, o[q] - v[i].t);
        if (q > 0) d = Math.min(d, v[i].t - o[q - 1]);
        w = d < STROKE_CAP_MS ? d : 0.0;
      }
      s.width.push(w);
      s.size.push(j - i);
      s.lead.push(v[i].f);
      s.first.push(i);
      let mk = 0;
      for (let q = i; q < j; q++) mk |= 1 << v[q].f;
      s.mask.push(mk);
      i = j;
    }
    return s;
  }

  function noteConsistency(nt, nc, i) {
    const n = nt.length;
    const a = i >= MANIP_WINDOW ? i - MANIP_WINDOW : 0;
    const b = Math.min(n, i + MANIP_WINDOW + 1);
    let best = 0.0;
    for (let P = 1; P <= MANIP_PERIOD_MAX; P++) {
      if (b < a + P + 4) break;
      let miss = 0.0, cnt = 0;
      for (let q = a; q + P < b; q++, cnt++) {
        if (q + P + 1 >= b) break;
        if (nc[q] !== nc[q + P] || nc[q + 1] !== nc[q + P + 1]) { miss += 1.0; continue; }
        const g1 = nt[q + 1] - nt[q], g2 = nt[q + P + 1] - nt[q + P];
        const med = 0.5 * (g1 + g2);
        const tol = Math.sqrt(MANIP_PACE * med * MANIP_PACE * med + MANIP_PACE_FLOOR_MS * MANIP_PACE_FLOOR_MS);
        miss += smoothstep01(Math.abs(g1 - g2) / tol);
      }
      best = Math.max(best, 1.0 - miss / cnt - MANIP_PERIOD_COST * (P - 1));
    }
    return best;
  }

  function strokeConsistency(hv, s) {
    const all = [];
    for (let h = 0; h < 2; h++)
      for (let q = 0; q < hv[h].length; q++) all.push({ t: hv[h][q].t, c: 2 * h + hv[h][q].f, h, q });
    all.sort((a, b) => a.t - b.t || a.c - b.c);
    for (let e = 0; e < all.length;) {
      let f = e + 1;
      while (f < all.length && all[f].t - all[e].t <= MANIP_FLAM_MS) all[f++].t = all[e].t;
      const seg = all.slice(e, f).sort((a, b) => a.c - b.c);
      for (let q = 0; q < seg.length; q++) all[e + q] = seg[q];
      e = f;
    }
    const nt = all.map(e => e.t), nc = all.map(e => e.c);
    const per = [zeros(hv[0].length), zeros(hv[1].length)];
    for (let e = 0; e < all.length; e++) per[all[e].h][all[e].q] = noteConsistency(nt, nc, e);
    const out = [[], []];
    for (let h = 0; h < 2; h++) {
      out[h] = zeros(s[h].t.length);
      for (let k = 0; k < out[h].length; k++) {
        let sum = 0.0;
        for (let q = 0; q < s[h].size[k]; q++) sum += per[h][s[h].first[k] + q];
        out[h][k] = sum / s[h].size[k];
      }
    }
    return out;
  }

  function wristCost(v, s, cons, other, grid) {
    const n = s.t.length;
    const chord = zeros(n), manip = zeros(n), merged = zeros(n), strike = zeros(n);
    for (let k = 0; k < n; k++) {
      let period = 0.0;
      if (k > 0) period = Math.max(period, s.t[k] - s.t[k - 1]);
      if (k + 1 < n) period = Math.max(period, s.t[k + 1] - s.t[k]);
      const phase = s.width[k] <= 0.0 ? 0.0 : period > 0.0 ? s.width[k] / period : 1.0;
      const near = 1.0 - smoothstep01(phase / CHORD_PHASE);
      const pair = s.size[k] === 2 && s.width[k] > 0.0;
      chord[k] = pair ? 0.0 : near;
      const loT = s.t[k] - 0.5 * s.width[k], hiT = s.t[k] + 0.5 * s.width[k];
      const q = firstNotBefore(other, loT);
      const across = q < other.length && other[q] > loT && other[q] < hiT;
      manip[k] = pair && !across ? 1.0 - (1.0 - near) * (1.0 - smoothstep01((cons[k] - MANIP_CONS_LO) / (MANIP_CONS_HI - MANIP_CONS_LO))) : 0.0;
      merged[k] = 1.0 - (1.0 - chord[k]) * (1.0 - manip[k]);
      strike[k] = s.size[k] === 1 ? 1.0 : smoothstep01((merged[k] - 0.2) / 0.6);
    }
    const run = zeros(n);
    for (let f = 1; f <= 2; f <<= 1) {
      const fw = zeros(n), bw = zeros(n);
      for (let k = 0; k < n; k++)
        if (s.mask[k] & f) fw[k] = strike[k] * (1.0 + (k > 0 && (s.mask[k - 1] & f) ? fw[k - 1] : 0.0));
      for (let k = n; k-- > 0;)
        if (s.mask[k] & f) bw[k] = strike[k] * (1.0 + (k + 1 < n && (s.mask[k + 1] & f) ? bw[k + 1] : 0.0));
      for (let k = 0; k < n; k++)
        if (s.mask[k] & f) run[k] = Math.max(run[k], fw[k] + bw[k] - strike[k]);
    }
    const rep = new Array(n).fill(1.0);
    {
      const rt = [], rm = [], rowOf = zeros(v.length);
      for (let q = 0; q < v.length; q++) {
        if (!rt.length || v[q].t !== rt[rt.length - 1]) { rt.push(v[q].t); rm.push(0); }
        rm[rm.length - 1] |= 1 << v[q].f;
        rowOf[q] = rt.length - 1;
      }
      const nr = rt.length, jacked = new Array(nr).fill(false);
      for (let k = 0; k < nr; k++)
        jacked[k] = (k > 0 && rm[k - 1] === rm[k]) || (k + 1 < nr && rm[k + 1] === rm[k]);
      const pace = (g1, g2) => 1.0 - smoothstep01(Math.max(g1, g2) / Math.max(Math.min(g1, g2), 1.0) - 2.0);
      const same = zeros(nr);
      for (let k = 1; k < nr; k++)
        if (rm[k] === rm[k - 1] || (jacked[k] && jacked[k - 1] && rm[k] !== 3 && rm[k - 1] !== 3))
          same[k] = pace(k >= 2 ? rt[k - 1] - rt[k - 2] : rt[k] - rt[k - 1], rt[k] - rt[k - 1]);
      const fw = zeros(nr), bw = zeros(nr);
      for (let k = 1; k < nr; k++) fw[k] = same[k] * (1.0 + fw[k - 1]);
      for (let k = nr; k-- > 1;) bw[k - 1] = same[k] * (1.0 + bw[k]);
      const sm = zeros(n), sf = zeros(n), sb = zeros(n);
      for (let k = 1; k < n; k++)
        if (s.mask[k] === s.mask[k - 1]) sm[k] = pace(k >= 2 ? s.t[k - 1] - s.t[k - 2] : s.t[k] - s.t[k - 1], s.t[k] - s.t[k - 1]);
      for (let k = 1; k < n; k++) sf[k] = sm[k] * (1.0 + sf[k - 1]);
      for (let k = n; k-- > 1;) sb[k - 1] = sm[k] * (1.0 + sb[k]);
      for (let k = 0; k < n; k++) {
        const r = rowOf[s.first[k]];
        rep[k] = 1.0 + Math.max(fw[r] + bw[r], sf[k] + sb[k]);
      }
    }
    const rate = zeros(grid.length), rateM = zeros(grid.length), able = zeros(grid.length),
          mcurve = zeros(grid.length), jitw = zeros(grid.length);
    for (let i = 0; i + 1 < n; i++) {
      const gap = s.t[i + 1] - s.t[i];
      const r = (s.mask[i + 1] & s.mask[i]) !== 0
        ? smoothstep01((run[i] - ANCHOR_RUN_LO) / (ANCHOR_RUN_HI - ANCHOR_RUN_LO)) : 0.0;
      const a = 1.0 - (1.0 - chord[i]) * (1.0 - r);
      addSpan(able, grid, s.t[i], s.t[i + 1], a);
      addSpan(mcurve, grid, s.t[i], s.t[i + 1], manip[i]);
      const j = smoothstep01((rep[i] - JITTER_REP_LO) / (JITTER_REP_HI - JITTER_REP_LO));
      const share = gap > 0.0 && gap < JITTER_ONSET_MS ? Math.pow(gap / JITTER_ONSET_MS, JITTER_POW) : 1.0;
      addSpan(jitw, grid, s.t[i], s.t[i + 1], j * Math.min(1.0, (1.0 - share) / 0.1));
      const load = 1.0 + WRIST_CHORD_W * (s.size[i + 1] - 1.0);
      const off = s.size[i + 1] === 2 ? s.width[i + 1] / MANIP_TOL_MS : 0.0;
      const c = load * gapRate(gap, 0.0) *
        (gap > 0.0 ? Math.pow(WRIST_GAP_PIVOT_MS / gap, WRIST_GAP_POW - 2.0) : 1.0) *
        (1.0 - j * (1.0 - share));
      addSpan(rate, grid, s.t[i], s.t[i + 1], c);
      addSpan(rateM, grid, s.t[i], s.t[i + 1], c * (1.0 + Math.pow(off, MANIP_TOL_POW)));
    }
    const cost = techSum(grid, rate), costManip = techSum(grid, rateM);
    for (let i = 0; i < cost.length; i++) { cost[i] *= WRIST_W; costManip[i] *= WRIST_W; }
    return {
      cost, costManip,
      able: windowAvg(grid, able, WRIST_BLEND_MS),
      manip: windowAvg(grid, mcurve, WRIST_BLEND_MS),
      jitw: windowAvg(grid, jitw, WRIST_BLEND_MS)
    };
  }

  function handCost(f, W, i) {
    const w = clamp(W.able[i], 0.0, 1.0), m = clamp(W.manip[i], 0.0, 1.0);
    const h = (1.0 - w) * ((1.0 - m) * f + m * Math.min(f, W.costManip[i])) + w * W.cost[i];
    const j = clamp(W.jitw[i], 0.0, 1.0);
    return (1.0 - j) * h + j * Math.min(h, W.costManip[i]);
  }

  // returns {strain:[l,r], able:[l,r]}
  function techniqueStrain(x, byCol, grid) {
    const hv = [[], []], strokes = [];
    for (let h = 0; h < 2; h++) {
      const v = hv[h];
      for (let c = 2 * h; c < 2 * h + 2; c++)
        for (const n of byCol[c]) v.push({ t: n.h, f: c - 2 * h, tail: n.t });
      v.sort((a, b) => a.t - b.t || a.f - b.f);
      strokes[h] = groupStrokes(v);
    }
    const cons = strokeConsistency(hv, strokes);
    const out = [[], []], able = [[], []];
    for (let h = 0; h < 2; h++) {
      const v = hv[h];
      const J = repeatCost(v, grid);
      const S = motionCost(x, v, grid);
      const other = hv[1 - h].map(n => n.t);
      const W = wristCost(v, strokes[h], cons[h], other, grid);
      out[h] = zeros(grid.length);
      able[h] = zeros(grid.length);
      for (let i = 0; i < grid.length; i++) {
        out[h][i] = handCost(fingerMix(J[i], S[i]), W, i);
        const w = clamp(W.able[i], 0.0, 1.0), m = clamp(W.manip[i], 0.0, 1.0);
        able[h][i] = w + (1.0 - w) * m;
      }
    }
    return { strain: out, able };
  }

  // ---- stamina ----
  const STAMINA_GAIN = 2.2908, STAMINA_PROP = 0.90996, STAMINA_CAP = 1.6526, STAMINA_TANK = 50.918;
  const STAMINA_REFILL_REST_MS = 5000.0, STAMINA_REFILL_LEVEL_MS = 15000.0, STAM_INTERVAL_MS = 500.0;
  const STAMINA_DURABILITY = 0.029925, STAMINA_LEVEL_POW = 5.0, STAMINA_EASY = 0.17545;
  const STAMINA_EASY_WINDOW_MS = 4000;

  function mapLevel(grid, strain, w) {
    const n = strain[0].length, both = zeros(n);
    for (let i = 0; i < n; i++) both[i] = 0.5 * (strain[0][i] + strain[1][i]);
    const g = windowAvg(grid, both, STAMINA_EASY_WINDOW_MS);
    let acc = 0.0, tw = 0.0;
    for (let h = 0; h < 2; h++)
      for (let i = 0; i < n; i++) {
        if (!(g[i] > 0.0)) continue;
        const wd = Math.pow(g[i], STAMINA_LEVEL_POW) * w[h][i];
        acc += wd * g[i];
        tw += wd;
      }
    if (tw <= 0.0 || acc <= 0.0) return 0.0;
    const easy = STAMINA_EASY * acc / tw;
    let acc5 = 0.0, tw5 = 0.0;
    for (let h = 0; h < 2; h++)
      for (let i = 0; i < n; i++) {
        if (g[i] < easy) continue;
        const d = strain[h][i], d2 = d * d;
        acc5 += d2 * d2 * d * w[h][i];
        tw5 += w[h][i];
      }
    if (tw5 <= 0.0 || acc5 <= 0.0) return 0.0;
    return Math.pow(acc5 / tw5, 0.2);
  }

  function runTank(grid, strain, level) {
    const mod = new Array(strain.length).fill(1.0);
    let tank = 1.0, prev = 0.0, work = 0.0;
    for (let i = 0; i < strain.length; i++) {
      const step = i === 0 ? 0.0 : (grid[i] - grid[i - 1]) / STAM_INTERVAL_MS;
      const avs = 0.5 * (prev + strain[i]);
      prev = strain[i];
      const rel = avs / level;
      if (rel > 1.0) {
        tank -= (rel - 1.0) * step / STAMINA_TANK;
      } else {
        const tau = STAMINA_REFILL_REST_MS + STAMINA_REFILL_LEVEL_MS * rel * rel;
        tank += (1.0 - tank) * (1.0 - Math.exp(-step * STAM_INTERVAL_MS / tau));
      }
      tank = Math.max(tank, 0.0);
      work += rel * step * STAM_INTERVAL_MS / 60000.0;
      mod[i] = (1.0 + (STAMINA_CAP - 1.0) * (1.0 - tank)) *
               (1.0 + STAMINA_DURABILITY * Math.sqrt(work));
    }
    return mod;
  }

  function applyStamina(grid, strain, w) {
    const level = STAMINA_PROP * mapLevel(grid, strain, w);
    if (!(level > 0.0)) return;
    for (let h = 0; h < 2; h++) {
      const mod = runTank(grid, strain[h], level);
      for (let i = 0; i < mod.length; i++)
        strain[h][i] *= Math.max(0.0, 1.0 + STAMINA_GAIN * (mod[i] - 1.0));
    }
  }

  // ---- combine hands ----
  const HAND_P_SYNC = 6.1324, HAND_P_ALT = 2.526, SWITCH_MIX = 0.16864, SWITCH_WINDOW_MS = 500.0;

  function handSync(able, rows, grid) {
    const s = zeros(able[0].length), sw = zeros(grid.length);
    const pt = [], ch = [];
    for (let r = 1; r < rows.length; r++) {
      const a = rows[r - 1].mask, b = rows[r].mask;
      if (rows[r - 1].size !== 1 || rows[r].size !== 1) continue;
      pt.push(rows[r].t);
      ch.push(((a & 3) !== 0) !== ((b & 3) !== 0) ? 1.0 : 0.0);
    }
    const cum = zeros(ch.length + 1);
    for (let k = 0; k < ch.length; k++) cum[k + 1] = cum[k] + ch[k];
    let lo = 0, hi = 0;
    for (let i = 0; i < grid.length; i++) {
      while (lo < pt.length && pt[lo] < grid[i] - SWITCH_WINDOW_MS) lo++;
      while (hi < pt.length && pt[hi] <= grid[i] + SWITCH_WINDOW_MS) hi++;
      sw[i] = hi > lo ? (cum[hi] - cum[lo]) / (hi - lo) : 0.0;
    }
    for (let i = 0; i < s.length; i++) {
      const a = clamp(0.5 * (able[0][i] + able[1][i]), 0.0, 1.0);
      s[i] = clamp((1.0 - SWITCH_MIX) * a + SWITCH_MIX * (1.0 - sw[i]), 0.0, 1.0);
    }
    return s;
  }

  function combineHands(strain, sync) {
    const out = zeros(strain[0].length);
    for (let i = 0; i < out.length; i++) {
      const a = Math.max(strain[0][i], 0.0), b = Math.max(strain[1][i], 0.0);
      const hi = Math.max(a, b);
      if (hi <= 0.0) continue;
      if (Math.min(a, b) <= 0.0) { out[i] = hi; continue; }
      const s = clamp(sync[i], 0.0, 1.0);
      const p = HAND_P_ALT + (HAND_P_SYNC - HAND_P_ALT) * s;
      const lo = Math.min(a, b) / hi;
      out[i] = hi * Math.pow(1.0 + Math.pow(lo, p), 1.0 / p);
    }
    return out;
  }

  // ---- hold costs (overall path: rel + weight + cross) ----
  const HOLD_PRESS_W = [
    [0.00, 1.00, 0.20, 0.15],
    [1.00, 0.00, 0.20, 0.20],
    [0.20, 0.20, 0.00, 1.00],
    [0.15, 0.20, 1.00, 0.00]
  ];
  const LN_WEIGHT = 0.05, REL_GAIN = 0.75, REL_MID = 0.75, REL_GAP_WEIGHT = 0.5;
  const LX_GAIN = 0.8, LX_RAMP_MS = 150.0, LX_STACK = 1.0;

  // byCol: this hand's columns only (others empty); noteSeq: this hand's notes.
  function holdCosts(x, byCol, noteSeq, grid) {
    const tailSeq = noteSeq.filter(n => n.t >= 0).sort((p, q) => p.t - q.t); // stable in JS
    const R = zeros(grid.length), W = zeros(grid.length), X = zeros(grid.length);
    const invX = 1.0 / x;
    const sigmoid = I => 1.0 / (1.0 + Math.exp(-5.0 * (I - REL_MID)));
    const colTimes = byCol.map(c => c.map(n => n.h));

    const rel = [], Ilist = [];
    for (const n of tailSeq) {
      const len = n.t - n.h;
      if (len <= LN_TAP_MS) continue;
      let hj = 1e9;
      const times = colTimes[n.k];
      const idx = firstNotBefore(times, n.h);
      if (idx + 1 < times.length) hj = times[idx + 1];
      const sh = sigmoid(0.001 * (len - LN_TAP_MS) * invX);
      const st = sigmoid(0.001 * Math.max(hj - n.t, 0.0) * invX);
      rel.push(n);
      Ilist.push((sh + REL_GAP_WEIGHT * st) / (1.0 + REL_GAP_WEIGHT));
    }
    for (let i = 0; i + 1 < rel.length; i++) {
      const tStart = rel[i].t, tEnd = rel[i + 1].t;
      if (tEnd <= tStart) continue;
      const deltaR = 0.001 * (tEnd - tStart);
      const val = REL_GAIN * 0.08 / Math.sqrt(deltaR) * invX *
                  (1.0 + 0.8 * (Ilist[i] + Ilist[i + 1]));
      addSpan(R, grid, tStart, tEnd, val);
    }
    for (const n of noteSeq) {
      if (n.t < 0) continue;
      addSpan(W, grid, n.h, n.h + 1.0, 1000.0 * LN_WEIGHT);
    }
    const holds = [[], [], [], []];
    for (let k = 0; k < 4; k++)
      for (const n of byCol[k]) if (n.t >= 0) holds[k].push(n);
    const cur = [0, 0, 0, 0];
    for (const press of noteSeq) {
      const t = press.h;
      let sum = 0.0, worst = 0.0;
      for (let k = 0; k < 4; k++) {
        if (k === press.k) continue;
        const hk = holds[k];
        while (cur[k] < hk.length && hk[cur[k]].t < t) cur[k]++;
        if (cur[k] >= hk.length) continue;
        const h = hk[cur[k]];
        const d = Math.min(t - h.h, h.t - t);
        if (d <= 0.0) continue;
        const pair = HOLD_PRESS_W[k][press.k] * Math.min(1.0, d / LX_RAMP_MS);
        sum += pair;
        worst = Math.max(worst, pair);
      }
      if (sum <= 0.0) continue;
      const acc = worst + LX_STACK * (sum - worst);
      addSpan(X, grid, t, t + 1.0, 1000.0 * LX_GAIN * acc);
    }
    return {
      rel: windowSum(grid, R, WINDOW_MS, 0.001),
      weight: windowSum(grid, W, WINDOW_MS, 0.001),
      cross: windowSum(grid, X, WINDOW_MS, 0.001)
    };
  }

  // ---- aggregation ----
  const RATING_SCALE = 7.528655953984781;
  const AGG_POWER = 3.8724, AGG_TARGET_LOSS = 0.02, SOLVE_STEPS = 40, NOTE_DAMP_N = 60.0;

  function binStrain(strain) {
    const bin = new Array(strain.length).fill(-1), dp = [];
    const lo = Math.log(1e-4), step = Math.log(1.01);
    const groups = new Map();
    for (let i = 0; i < strain.length; i++)
      if (strain[i] > 1e-4) {
        const key = Math.trunc((Math.log(strain[i]) - lo) / step);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(i);
      }
    for (const idx of groups.values()) {
      let sum = 0.0;
      for (const i of idx) sum += strain[i];
      for (const i of idx) bin[i] = dp.length;
      dp.push(Math.pow(sum / idx.length, AGG_POWER));
    }
    return { bin, dp };
  }

  function solveSkill(bw, dp, meanW) {
    const target = AGG_TARGET_LOSS * meanW;
    let cap = 0.0, dmax = 0.0;
    for (let b = 0; b < bw.length; b++)
      if (bw[b] > 0.0) { cap += bw[b]; dmax = Math.max(dmax, dp[b]); }
    if (cap <= target || dmax <= 0.0) return 0.0;
    let lo = Math.log(dmax) - 200.0, hi = Math.log(dmax) + 60.0;
    for (let it = 0; it < SOLVE_STEPS; it++) {
      const mid = 0.5 * (lo + hi), inv = Math.exp(-mid);
      let loss = 0.0;
      for (let b = 0; b < bw.length; b++)
        if (bw[b] > 0.0) loss += bw[b] * (1.0 - Math.exp(-0.05 * dp[b] * inv));
      if (loss > target) lo = mid; else hi = mid;
    }
    return Math.exp(0.5 * (lo + hi) / AGG_POWER);
  }

  function ratingFromBins(pd, w, totalNotes) {
    let totalW = 0.0;
    for (const v of w) totalW += v;
    if (totalW <= 0.0) return 0.0;
    const bw = zeros(pd.dp.length);
    for (let i = 0; i < w.length; i++)
      if (pd.bin[i] >= 0) bw[pd.bin[i]] += w[i];
    let raw = solveSkill(bw, pd.dp, totalW);
    raw *= totalNotes / (totalNotes + NOTE_DAMP_N);
    return raw * 0.975 * RATING_SCALE;
  }

  function noteWeights(grid, ns) {
    const ht = ns.map(n => n.h);
    const n = grid.length, w = zeros(n);
    let lo = 0, hi = 0;
    for (let i = 0; i < n; i++) {
      while (lo < ht.length && ht[lo] < grid[i] - WINDOW_MS) lo++;
      while (hi < ht.length && ht[hi] < grid[i] + WINDOW_MS) hi++;
      const gap = i === 0 ? (grid[1] - grid[0]) / 2.0
        : i === n - 1 ? (grid[n - 1] - grid[n - 2]) / 2.0
        : (grid[i + 1] - grid[i - 1]) / 2.0;
      w[i] = (hi - lo) * gap;
    }
    return w;
  }

  // ---- dan scale (dan_scale.py) ----
  const DAN_LNR0 = 6.1400000000000006, DAN_STEP = 0.01;
  const DAN_SLOPE_LO = 1.3636185681423285, DAN_SLOPE_HI = 3.997036617938226;
  const DAN_KNOT = [1.695971286,1.710070004,1.726156061,1.74431758,1.764518862,1.786724452,1.810899133,1.837007933,1.865016118,1.894889196,1.926592916,1.960093267,1.995356482,2.032349033,2.071037632,2.111389234,2.153371034,2.196950469,2.242095217,2.288773195,2.336952564,2.386601724,2.437689317,2.490184226,2.544055575,2.599272728,2.655805291,2.713623112,2.772696278,2.83299512,2.894490206,2.957152348,3.0209526,3.085862253,3.151852842,3.218896144,3.286964174,3.35602919,3.426063691,3.497040416,3.568932347,3.641712705,3.715354954,3.789832796,3.865120178,3.941191285,4.018020544,4.095582625,4.173852435,4.252805125,4.332416087,4.412660954,4.493515598,4.574956134,4.656958918,4.739500547,4.822557858,4.90610793,4.990128083,5.074595879,5.159489118,5.244785844,5.330464341,5.416503135,5.502880991,5.589576917,5.676570161,5.763840213,5.851366802,5.939129902,6.027109723,6.11528672,6.203641587,6.292155261,6.380808918,6.469583976,6.558462094,6.647425171,6.73645535,6.825535011,6.914646779,7.003773517,7.092898331,7.182004567,7.271075813,7.360095896,7.449048888,7.537919097,7.626691076,7.715349617,7.803879755,7.892266764,7.98049616,8.068553699,8.156425381,8.244097444,8.331556367,8.418788873,8.505781924,8.592522722,8.678998713,8.765129072,8.847562069,8.92525146,8.99922594,9.070405297,9.139606951,9.207552277,9.274872708,9.342115621,9.409750021,9.47817201,9.547710055,9.618630059,9.691140229,9.765395753,9.841503289,9.919525256,9.999483957,10.08136551,10.16512359,10.25068303,10.33794323,10.42678139,10.51705558,10.60860768,10.7012661,10.79484844,10.88916389,10.98401555,11.07920262,11.17452236,11.26977201,11.36475051,11.45926015,11.55310799,11.64610728,11.73807865,11.82885126,11.91826377,12.00616524,12.09241594,12.17688797,12.25946587,12.34004706,12.41854226,12.49487574,12.56898551,12.64082346,12.71035534,12.77756075,12.84243296,12.90497877,12.96521816,13.02318401,13.07892167,13.13248849,13.18395331,13.23339588,13.28090625,13.32658407,13.37054314,13.41316551,13.45468367,13.49516651,13.53468145,13.5732945,13.61107021,13.6480717,13.68436066,13.71999732,13.75504049,13.78954752,13.82357435,13.85717546,13.89040388,13.92331124,13.9559477,13.98836198,14.02060138,14.05271174,14.08473748,14.11672156,14.14870553,14.18072948,14.21283205,14.24505047,14.27742051,14.30997652,14.34275138,14.37577656,14.40908208,14.44269651,14.47664701,14.51095928,14.54565757,14.58076472,14.6163021,14.65228968,14.68874594,14.72568797,14.76313139,14.80109039,14.83957773,14.87860471,14.91818121,14.95831567,14.99901507,15.04028497,15.0821295,15.12455132,15.16755168,15.21113037,15.25528576,15.30001477,15.34531288,15.39117413,15.43759113,15.48455505,15.5320556,15.58008107,15.62861832,15.67765275,15.72716833,15.77714759,15.82757162,15.87842008,15.92967118,15.98130169,16.03328695,16.08560085,16.13821585,16.19110297,16.24423178,16.29757043,16.35108562,16.40474261,16.45850522,16.51233583,16.56619539,16.6200434,16.67383793,16.72753561,16.78109163,16.83445972,16.88759221,16.94043996,16.9929524,17.04507754,17.09676191,17.14795064,17.19858739,17.24861441,17.2979725,17.346601,17.39443785,17.44141951,17.48748103,17.53255602,17.57657663,17.61947358,17.66117617,17.70162357];
  function toDan(raw) {
    if (!(raw > 0)) return 0.0;
    const x = (Math.log(raw) - DAN_LNR0) / DAN_STEP;
    const last = DAN_KNOT.length - 1;
    if (x <= 0) return DAN_KNOT[0] + DAN_SLOPE_LO * DAN_STEP * x;
    if (x >= last) return DAN_KNOT[last] + DAN_SLOPE_HI * DAN_STEP * (x - last);
    const i = Math.trunc(x), f = x - i;
    return DAN_KNOT[i] + f * (DAN_KNOT[i + 1] - DAN_KNOT[i]);
  }

  // ---- analyse (overall only) ----
  const seq = [], last = [-1, -1, -1, -1];
  for (const n of notes) {
    const j = last[n.k];
    if (j >= 0 && n.h - seq[j].h <= DUP_MS) { seq[j].t = Math.max(seq[j].t, n.t); continue; }
    last[n.k] = seq.length;
    seq.push({ k: n.k, h: n.h, t: n.t });
  }
  if (seq.length < 2) return 0;
  const byCol = [[], [], [], []], byHand = [[], []];
  let end = 0;
  for (const n of seq) {
    byCol[n.k].push(n);
    byHand[(n.k / 2) | 0].push(n);
    end = Math.max(end, n.h, n.t);
  }
  const grid = [];
  for (let t = 0.0; t <= end + 1000.0; t += GRID_MS) grid.push(t);
  const x = hitWindowUnit();

  const tech = techniqueStrain(x, byCol, grid);
  const strain = tech.strain, able = tech.able;
  for (let h = 0; h < 2; h++) {
    const cols = [[], [], [], []];
    for (let c = 2 * h; c < 2 * h + 2; c++) cols[c] = byCol[c];
    const holds = holdCosts(x, cols, byHand[h], grid);
    for (let i = 0; i < grid.length; i++) {
      const l = holds.rel[i] + holds.weight[i] + holds.cross[i];
      if (l > 0.0) strain[h][i] += LN_W * Math.pow(l, LN_X);
    }
  }
  const w = [noteWeights(grid, byHand[0]), noteWeights(grid, byHand[1])];
  applyStamina(grid, strain, w);

  const rows = [];
  for (const n of seq) {
    if (!rows.length || rows[rows.length - 1].t !== n.h) rows.push({ t: n.h, mask: 0, size: 0 });
    rows[rows.length - 1].mask |= 1 << n.k;
    rows[rows.length - 1].size = colCount(rows[rows.length - 1].mask);
  }
  const sync = handSync(able, rows, grid);
  const all = combineHands(strain, sync);
  const weights = noteWeights(grid, seq);
  const raw = ratingFromBins(binStrain(all), weights, seq.length);
  return toDan(raw);
}
