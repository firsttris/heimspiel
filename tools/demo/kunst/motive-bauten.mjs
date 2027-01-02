import { n, rect, circle, path, poly, reihe } from "./stift.mjs";

/** Der Turm auf seiner Insel, mit der Laterne bei (x, y). */
function turm(a, x, y) {
  const { h, u } = a;
  const [top, base] = [y + u * 0.035, h * 0.74 - u * 0.12];
  a.add(
    poly(
      [
        [x - u * 0.042, top],
        [x + u * 0.042, top],
        [x + u * 0.07, base],
        [x - u * 0.07, base],
      ],
      "#ece7dd",
    ),
  );
  for (const i of reihe(1, 5, 2)) {
    const at = (k) => top + ((base - top) * k) / 5;
    const half = (k) => u * (0.042 + (0.028 * k) / 5);
    a.add(
      poly(
        [
          [x - half(i), at(i)],
          [x + half(i), at(i)],
          [x + half(i + 1), at(i + 1)],
          [x - half(i + 1), at(i + 1)],
        ],
        "#c8403a",
      ),
    );
  }
  a.add(
    rect(x - u * 0.055, y + u * 0.022, u * 0.11, u * 0.018, "#0b0f1c"),
    rect(x - u * 0.032, y - u * 0.028, u * 0.064, u * 0.05, "#fff1b8"),
    poly(
      [
        [x - u * 0.045, y - u * 0.028],
        [x + u * 0.045, y - u * 0.028],
        [x, y - u * 0.085],
      ],
      "#c8403a",
    ),
    circle(x, y, u * 0.12, a.glow("#fff1b8", 0.9)),
  );
}

export const BAUTEN = {
  weltall(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1]);
    for (const i of reihe(0, 5)) a.add(circle(r() * w, r() * h, u * (0.2 + r() * 0.35), a.glow(i % 2 ? p[2] : p[3], 0.4)));
    a.stars(260, 1);
    const [x, y, R] = [w * fx, h * 0.46, u * 0.31];
    a.add(circle(x, y, R * 1.7, a.glow(p[4], 0.5, 0.55)));
    const ring = (front) =>
      path(`M${n(x - R * 1.9)} ${n(y)}A${n(R * 1.9)} ${n(R * 0.46)} 0 0 ${front ? 0 : 1} ${n(x + R * 1.9)} ${n(y)}`, "none", `stroke="${p[5]}" stroke-width="${n(R * 0.13)}" opacity="0.85" transform="rotate(-18 ${n(x)} ${n(y)})"`);
    a.add(ring(false), circle(x, y, R, a.grad([p[4], p[3], p[0]], [0.15, 0.1, 0.85, 0.95])));
    const clip = `c${a.id++}`;
    a.defs.push(`<clipPath id="${clip}"><circle cx="${n(x)}" cy="${n(y)}" r="${n(R)}"/></clipPath>`);
    a.add(
      `<g clip-path="url(#${clip})" opacity="0.35" transform="rotate(-18 ${n(x)} ${n(y)})">${Array.from({ length: 7 }, (_, i) => rect(x - R * 1.4, y - R + i * R * 0.31 + r() * R * 0.1, R * 2.8, R * (0.04 + r() * 0.1), i % 2 ? p[5] : p[0])).join("")}</g>`,
    );
    a.add(circle(x + R * 0.3, y + R * 0.2, R * 1.05, a.glow(p[0], 0.85, 0.7), `clip-path="url(#${clip})"`), ring(true));
    a.orb(x - R * 1.35, y - R * 1.05, R * 0.14, "#e8e4f4", p[4]);
    const [sx, sy, s] = [x - R * 0.9, y + R * 1.25, u * 0.075];
    a.add(
      path(`M${n(sx)} ${n(sy)}l${n(-s * 2.4)} ${n(s * 1.15)}l${n(s * 2.1)} ${n(-s * 1.5)}Z`, a.glow("#ffd27a", 1, 0.8)),
      poly(
        [
          [sx + s * 0.9, sy - s * 0.65],
          [sx - s * 0.1, sy - s * 0.25],
          [sx - s * 0.5, sy - s * 0.55],
          [sx - s * 0.25, sy],
          [sx - s * 0.45, sy + s * 0.42],
          [sx + s * 0.1, sy + s * 0.16],
        ],
        "#f4f1ee",
      ),
    );
  },
  stadt(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1], p[2]);
    a.stars(60, 0.3);
    a.orb(w * fx, h * 0.32, u * 0.19, p[3]);
    const row = (base, tall, fill, lit, wide) => {
      // let: Häuser verschiedener Breite nebeneinander
      for (let x = -u * 0.05; x < w; ) {
        const bw = u * (wide * (0.6 + r()));
        const bh = h * (tall * (0.35 + r() * 0.65));
        a.add(rect(x, base - bh, bw, h, fill));
        if (r() < 0.25) a.add(rect(x + bw * 0.46, base - bh - u * 0.07, u * 0.006, u * 0.07, fill), circle(x + bw * 0.46 + u * 0.003, base - bh - u * 0.07, u * 0.006, "#ff5a5a"));
        // let: Stockwerke bis zum Boden
        for (let yy = base - bh + u * 0.02; yy < base - u * 0.02; yy += u * 0.028)
          for (const xx of reihe(x + u * 0.014, x + bw - u * 0.018, u * 0.024)) if (r() < lit) a.add(rect(xx, yy, u * 0.01, u * 0.014, r() < 0.8 ? p[4] : p[5], 'opacity="0.9"'));
        x += bw + u * 0.004;
      }
    };
    row(h * 0.68, 0.3, p[1], 0.05, 0.07);
    a.add(
      rect(
        0,
        h * 0.5,
        w,
        h * 0.2,
        a.grad([
          [p[2], 0, 0],
          [p[2], 1, 0.6],
        ]),
      ),
    );
    row(h * 0.74, 0.34, "#140f24", 0.16, 0.11);
    a.add(rect(0, h * 0.74, w, h * 0.26, a.grad([p[2], "#08060f"])));
    for (const _i of reihe(0, 90)) {
      const y = h * (0.75 + r() * 0.24);
      const near = r() < 0.5;
      a.add(rect(near ? w * fx + (r() - 0.5) * u * 0.34 : r() * w, y, u * (0.02 + r() * 0.08), u * 0.004, near ? p[3] : r() < 0.5 ? p[4] : p[5], `opacity="${n(0.25 + r() * 0.5)}"`));
    }
    a.add(rect(0, h * 0.86, w, h * 0.14, "#08060f", 'opacity="0.6"'));
    for (const _i of reihe(0, 130)) {
      const [x, y] = [r() * w, r() * h];
      a.add(path(`M${n(x)} ${n(y)}l${n(-u * 0.012)} ${n(u * 0.05)}`, "none", 'stroke="#cfe4ff" stroke-width="1.2" opacity="0.18"'));
    }
  },
  leuchtturm(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1], p[2]);
    a.stars(80, 0.3);
    const [x, y] = [w * fx, h * 0.33];
    a.ridge(h * 0.62, h * 0.05, p[3], { soft: true });
    a.add(rect(0, h * 0.63, w, h * 0.37, a.grad([p[2], p[3], "#050a14"])));
    for (const _i of reihe(0, 70)) {
      const yy = h * (0.64 + r() ** 1.4 * 0.35);
      a.add(rect(r() * w, yy, u * (0.04 + r() * 0.14) * (yy / h), u * 0.003, p[4], `opacity="${n(0.15 + r() * 0.4)}"`));
    }
    a.add(
      poly(
        [
          [x, y],
          [x - u * 1.5, y - u * 0.34],
          [x - u * 1.5, y + u * 0.1],
        ],
        a.grad(
          [
            ["#fff1b8", 0, 0],
            ["#fff1b8", 1, 0.75],
          ],
          [0, 0, 1, 0],
        ),
      ),
    );
    a.add(
      poly(
        [
          [x, y],
          [x + u * 1.5, y - u * 0.05],
          [x + u * 1.5, y + u * 0.22],
        ],
        a.grad(
          [
            ["#fff1b8", 0, 0.5],
            ["#fff1b8", 1, 0],
          ],
          [0, 0, 1, 0],
        ),
      ),
    );
    a.add(
      path(
        `M${n(x - u * 0.34)} ${n(h * 0.74)}q${n(u * 0.07)} ${n(-u * 0.11)} ${n(u * 0.19)} ${n(-u * 0.1)}l${n(u * 0.08)} ${n(-u * 0.04)}l${n(u * 0.2)} ${n(u * 0.01)}q${n(u * 0.14)} ${n(u * 0.03)} ${n(u * 0.22)} ${n(u * 0.13)}Z`,
        "#0b0f1c",
      ),
    );
    turm(a, x, y);
  },
  synth(a, p, fx) {
    const { w, h, u, r } = a;
    const horizon = h * 0.6;
    a.sky(p[0], p[1], p[2]);
    a.stars(110, 0.4);
    const [x, R] = [w * fx, u * 0.3];
    a.add(circle(x, horizon - R * 0.5, R * 2, a.glow(p[3], 0.55)));
    const mask = `m${a.id++}`;
    a.defs.push(`<mask id="${mask}">${rect(0, 0, w, h, "#fff")}${Array.from({ length: 6 }, (_, i) => rect(0, horizon - R * 0.9 + i * R * 0.16, w, R * (0.02 + i * 0.014), "#000")).join("")}</mask>`);
    a.add(circle(x, horizon - R * 0.5, R, a.grad([p[4], p[3]]), `mask="url(#${mask})"`));
    a.ridge(horizon - h * 0.02, h * 0.09, "#1a0b33", { extra: `stroke="${p[5]}" stroke-width="${n(u * 0.004)}"` });
    a.add(rect(0, horizon, w, h - horizon, a.grad(["#2a0d45", "#07030f"])), rect(0, horizon - 1, w, u * 0.006, p[5]));
    const line = (d, o) => path(d, "none", `stroke="${p[5]}" stroke-width="${n(u * 0.0035)}" opacity="${o}"`);
    for (const i of reihe(-14, 14 + 1)) a.add(line(`M${n(x + i * u * 0.025)} ${n(horizon)}L${n(x + i * u * 0.24)} ${h}`, 0.7));
    for (const i of reihe(1, 11)) a.add(line(`M0 ${n(horizon + (h - horizon) * (i / 10) ** 1.9)}H${w}`, 0.35 + i * 0.06));
    const [cx, cy, s] = [x, h * 0.74, u * 0.26];
    a.add(
      path(
        `M${n(cx - s * 0.5)} ${n(cy)}l${n(s * 0.06)} ${n(-s * 0.13)}l${n(s * 0.16)} ${n(-s * 0.02)}l${n(s * 0.1)} ${n(-s * 0.12)}h${n(s * 0.36)}l${n(s * 0.1)} ${n(s * 0.12)}l${n(s * 0.16)} ${n(s * 0.02)}l${n(s * 0.06)} ${n(s * 0.13)}Z`,
        "#0b0418",
        `stroke="${p[5]}" stroke-width="${n(u * 0.004)}"`,
      ),
      rect(cx - s * 0.42, cy - s * 0.09, s * 0.2, s * 0.035, "#ff3d6e"),
      rect(cx + s * 0.22, cy - s * 0.09, s * 0.2, s * 0.035, "#ff3d6e"),
      rect(cx - s * 0.44, cy, s * 0.14, s * 0.07, "#05020a"),
      rect(cx + s * 0.3, cy, s * 0.14, s * 0.07, "#05020a"),
    );
    for (const side of [-1, 1]) {
      const [tx, ty] = [x + side * Math.min(u * 0.42, w * 0.4), h * 0.72];
      a.add(path(`M${n(tx)} ${n(ty)}q${n(side * u * 0.035)} ${n(-u * 0.17)} ${n(-side * u * 0.02)} ${n(-u * 0.33)}`, "none", `stroke="#0b0418" stroke-width="${n(u * 0.018)}" stroke-linecap="round"`));
      for (const i of reihe(0, 6)) {
        const ang = (i / 6) * Math.PI * 2 + r();
        a.add(
          path(
            `M${n(tx - side * u * 0.02)} ${n(ty - u * 0.33)}q${n(Math.cos(ang) * u * 0.08)} ${n(Math.sin(ang) * u * 0.05 - u * 0.04)} ${n(Math.cos(ang) * u * 0.14)} ${n(Math.sin(ang) * u * 0.06 + u * 0.02)}`,
            "none",
            `stroke="#0b0418" stroke-width="${n(u * 0.016)}" stroke-linecap="round"`,
          ),
        );
      }
    }
  },
  formen(a, p, fx) {
    const { w, h, u, r } = a;
    a.add(rect(0, 0, w, h, p[0]));
    const [x, y] = [w * fx, h * 0.46];
    const s = u * 0.17;
    for (const i of reihe(-8, 9))
      for (const j of reihe(-6, 6 + 1)) {
        const [cx, cy] = [x + i * s, y + j * s];
        if (cx < -s || cx > w + s || cy < -s || cy > h + s) continue;
        const far = Math.hypot(i, j * 1.15);
        if (far < 2.1) continue;
        const color = p[1 + Math.floor(r() * 4)];
        const kind = Math.floor(r() * 6);
        const fade = `opacity="${n(Math.max(0.22, 1 - far * 0.11))}"`;
        if (kind === 0) a.add(circle(cx, cy, s * 0.42, color, fade));
        else if (kind === 1) a.add(path(`M${n(cx - s / 2)} ${n(cy + s / 2)}A${n(s)} ${n(s)} 0 0 1 ${n(cx + s / 2)} ${n(cy - s / 2)}V${n(cy + s / 2)}Z`, color, fade));
        else if (kind === 2)
          a.add(
            poly(
              [
                [cx - s / 2, cy + s / 2],
                [cx, cy - s / 2],
                [cx + s / 2, cy + s / 2],
              ],
              color,
              fade,
            ),
          );
        else if (kind === 3) a.add(path(`M${n(cx - s / 2)} ${n(cy)}A${n(s / 2)} ${n(s / 2)} 0 0 1 ${n(cx + s / 2)} ${n(cy)}Z`, color, fade));
      }
    a.add(circle(x, y, s * 2.15, p[1]), circle(x, y, s * 1.6, p[0]), circle(x, y, s * 1.15, p[2]));
    a.add(path(`M${n(x)} ${n(y - s * 2.15)}A${n(s * 2.15)} ${n(s * 2.15)} 0 0 1 ${n(x + s * 2.15)} ${n(y)}L${n(x)} ${n(y)}Z`, p[3]));
    a.add(circle(x, y, s * 0.55, p[4]), rect(x - s * 2.6, y - s * 0.07, s * 5.2, s * 0.14, p[5] ?? "#14121a"), circle(x - s * 2.6, y, s * 0.22, p[3]), circle(x + s * 2.6, y, s * 0.22, p[2]));
  },
  burg(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1], p[2]);
    a.stars(90, 0.35);
    a.orb(w * fx + u * 0.06, h * 0.33, u * 0.23, p[3]);
    for (const _i of reihe(0, 9)) a.add(`<ellipse cx="${n(r() * w)}" cy="${n(h * (0.22 + r() * 0.3))}" rx="${n(u * (0.12 + r() * 0.2))}" ry="${n(u * 0.018)}" fill="${p[1]}" opacity="0.7" ${a.blur(u * 0.008)}/>`);
    a.ridge(h * 0.66, h * 0.16, p[4], { soft: true });
    const [x, y, s] = [w * fx, h * 0.62, u * 0.34];
    const dark = "#0e0a18";
    a.add(path(`M${n(x - s * 1.1)} ${h}L${n(x - s * 0.62)} ${n(y + s * 0.2)}L${n(x - s * 0.45)} ${n(y)}H${n(x + s * 0.45)}L${n(x + s * 0.7)} ${n(y + s * 0.34)}L${n(x + s * 1.2)} ${h}Z`, dark));
    const tower = (tx, tw, th) => {
      a.add(
        rect(tx - tw / 2, y - th, tw, th + 4, dark),
        poly(
          [
            [tx - tw * 0.72, y - th],
            [tx, y - th - tw * 1.7],
            [tx + tw * 0.72, y - th],
          ],
          dark,
        ),
        path(`M${n(tx)} ${n(y - th - tw * 1.7)}v${n(-tw * 0.5)}h${n(tw * 0.6)}l${n(-tw * 0.15)} ${n(tw * 0.16)}l${n(tw * 0.15)} ${n(tw * 0.16)}h${n(-tw * 0.6)}`, "#c8403a"),
      );
      a.add(rect(tx - tw * 0.08, y - th + tw * 0.4, tw * 0.16, tw * 0.34, "#ffcf6a", `rx="${n(tw * 0.08)}"`));
    };
    a.add(rect(x - s * 0.44, y - s * 0.3, s * 0.88, s * 0.32, dark));
    for (const i of reihe(0, 9)) a.add(rect(x - s * 0.44 + i * s * 0.102, y - s * 0.35, s * 0.06, s * 0.06, dark));
    tower(x - s * 0.44, s * 0.19, s * 0.56);
    tower(x + s * 0.44, s * 0.17, s * 0.48);
    tower(x - s * 0.08, s * 0.25, s * 0.74);
    tower(x + s * 0.2, s * 0.13, s * 0.6);
    for (const i of reihe(0, 4)) a.add(rect(x - s * 0.3 + i * s * 0.18, y - s * 0.18, s * 0.035, s * 0.07, "#ffcf6a"));
    a.birds(w * fx - u * 0.28, h * 0.25, u * 0.022, dark, 7);
    a.add(
      rect(
        0,
        h * 0.7,
        w,
        h * 0.22,
        a.grad([
          [p[2], 0, 0],
          [p[2], 0.5, 0.45],
          [p[2], 1, 0],
        ]),
      ),
    );
    a.pines(h * 0.93, Math.round((w / u) * 10), u * 0.16, "#08050f", 0.05);
    a.ridge(h * 0.93, h * 0.03, "#08050f", { soft: true });
  },
  gleise(a, p, fx) {
    const { w, h, u, r } = a;
    const horizon = h * 0.55;
    a.sky(p[0], p[1], p[2]);
    const x = w * fx;
    a.orb(x, horizon - u * 0.09, u * 0.13, p[3]);
    for (const _i of reihe(0, 7)) a.add(`<ellipse cx="${n(r() * w)}" cy="${n(h * (0.08 + r() * 0.34))}" rx="${n(u * (0.15 + r() * 0.25))}" ry="${n(u * 0.015)}" fill="${p[4]}" opacity="0.65" ${a.blur(u * 0.008)}/>`);
    a.ridge(horizon - h * 0.03, h * 0.08, p[4], { soft: true });
    a.add(rect(0, horizon, w, h - horizon, a.grad([p[5], "#140a08"])));
    const rail = (side) =>
      a.add(
        poly(
          [
            [x + side * u * 0.012, horizon],
            [x + side * u * 0.017, horizon],
            [x + side * u * 0.33, h],
            [x + side * u * 0.29, h],
          ],
          "#e8b27a",
        ),
      );
    for (const i of reihe(0, 16)) {
      const k = (i / 16) ** 2.1;
      const y = horizon + (h - horizon) * k;
      const half = u * (0.025 + 0.4 * k);
      a.add(rect(x - half, y, half * 2, u * (0.003 + 0.028 * k), "#2a140c"));
    }
    rail(-1);
    rail(1);
    for (const i of reihe(0, 6).reverse()) {
      const k = (i / 6) ** 1.6;
      const px = x - u * (0.07 + 0.55 * k);
      const base = horizon + (h - horizon) * k * 0.65;
      const tall = u * (0.07 + 0.42 * k);
      a.add(rect(px, base - tall, u * (0.004 + 0.012 * k), tall, "#1a0c0a"), rect(px - tall * 0.12, base - tall * 0.92, tall * 0.26, u * (0.003 + 0.007 * k), "#1a0c0a"));
    }
    const [tx, s] = [x, u * 0.075];
    a.add(rect(tx - s / 2, horizon - s * 0.9, s, s * 0.95, "#1a0c0a", `rx="${n(s * 0.16)}"`), circle(tx, horizon - s * 0.42, s * 0.11, "#fff3c0"), circle(tx, horizon - s * 0.42, s * 0.5, a.glow("#ffe08a", 0.9)));
    for (const i of reihe(0, 5)) a.add(circle(tx + i * s * 0.5 + s * 0.2, horizon - s * (1.2 + i * 0.4), s * (0.28 + i * 0.13), "#f3dccb", `opacity="${n(0.5 - i * 0.08)}" ${a.blur(s * 0.08)}`));
    a.birds(w * (1 - fx) + u * 0.06, h * 0.22, u * 0.02, "#1a0c0a", 4);
  },
  /** Grobes Bild für alte Konsolen. */
  pixel(a, p, fx) {
    const { w, h, u, r } = a;
    const s = Math.round(u / 60);
    const px = (x, y, cw, ch, fill) => a.add(rect(Math.round(x) * s, Math.round(y) * s, Math.round(cw) * s, Math.round(ch) * s, fill, 'shape-rendering="crispEdges"'));
    const [cols, rows] = [Math.ceil(w / s), Math.ceil(h / s)];
    for (const i of reihe(0, 6)) px(0, (i * rows) / 8, cols, rows / 8 + 1, p[i]);
    px(0, (rows * 6) / 8, cols, rows / 4, p[5]);
    for (const _i of reihe(0, 60)) px(r() * cols, r() * rows * 0.3, 1, 1, "#fff");
    const mx = (w * fx) / s;
    for (const y of reihe(-7, 7 + 1)) px(mx + 6 - Math.sqrt(49 - y * y) + 6, rows * 0.24 + y, Math.sqrt(49 - y * y) * 2, 1, p[6]);
    const hill = (top, amp, fill, wave) => {
      for (const x of reihe(0, cols, 2)) {
        const y = top + Math.round((Math.sin(x / wave) + Math.sin(x / (wave * 0.4) + 2)) * amp);
        px(x, y, 2, rows - y, fill);
      }
    };
    hill(rows * 0.6, 4, p[7], 9);
    hill(rows * 0.7, 3, p[8], 6);
    const ground = Math.round(rows * 0.78);
    px(0, ground, cols, rows - ground, p[9]);
    px(0, ground, cols, 2, p[10]);
    for (const x of reihe(0, cols, 6)) for (const y of reihe(ground + 4, rows, 5)) px(x + ((y / 5) % 2) * 3, y, 4, 1, p[8]);
    for (const [bx, by] of [
      [-20, -16],
      [-16, -16],
      [-12, -16],
      [14, -26],
      [18, -26],
    ]) {
      px(mx + bx, ground + by, 4, 4, p[11]);
      px(mx + bx + 1, ground + by + 1, 2, 2, p[6]);
    }
    // Ein kleiner König mit Krone, Bart und Mantel.
    const SPRITE = [".y..y..y..", ".yy.yy.yy.", ".yyyyyyyy.", ".yryyryyy.", "..ssssss..", "..sksskss.", "..ssssssw.", ".wwwwwwww.", "ggwwwwwwgg", "gggwwwwggg", "sggyyyyggs", ".gggggggg.", "gggggggggg", "..kk..kk..", ".kkk..kkk."];
    const INK = { k: "#1a1020", r: "#e0453a", s: "#f4bd8a", g: "#2f9a6a", y: "#ffd23e", w: "#f4f1ee" };
    SPRITE.forEach((line, y) => [...line].forEach((c, x) => INK[c] && px(mx - 5 + x, ground - SPRITE.length + y, 1, 1, INK[c])));
    for (const [cx, cy] of [
      [-14, -22],
      [22, -10],
    ]) {
      px(mx + cx + 1, ground + cy, 3, 1, "#ffd23e");
      px(mx + cx, ground + cy + 1, 5, 3, "#ffd23e");
      px(mx + cx + 1, ground + cy + 4, 3, 1, "#ffd23e");
      px(mx + cx + 2, ground + cy + 1, 1, 3, "#c78a10");
    }
  },
};
