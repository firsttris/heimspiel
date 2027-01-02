import { n, rect, circle, path, poly, reihe } from "./stift.mjs";

export const NATUR = {
  berge(a, p, fx) {
    const { w, h, u } = a;
    a.sky(p[0], p[1], p[2]);
    a.stars(70, 0.35);
    a.orb(w * fx, h * 0.34, u * 0.14, p[3]);
    a.ridge(h * 0.52, h * 0.3, a.grad([p[4], p[2]]));
    a.ridge(h * 0.62, h * 0.24, p[4]);
    a.add(
      rect(
        0,
        h * 0.55,
        w,
        h * 0.2,
        a.grad([
          [p[2], 0, 0],
          [p[2], 0.6, 0.55],
          [p[2], 1, 0],
        ]),
      ),
    );
    a.ridge(h * 0.72, h * 0.16, p[5]);
    a.pines(h * 0.8, Math.round((w / u) * 14), u * 0.15, p[5]);
    a.ridge(h * 0.86, h * 0.07, "#07090d", { soft: true });
    a.figure(w * fx - u * 0.05, h * 0.87, u * 0.14, "#07090d");
    a.birds(w * fx + u * 0.18, h * 0.24, u * 0.025, p[5]);
  },
  wald(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1]);
    a.add(circle(w * fx, h * 0.42, u * 0.6, a.glow(p[2], 0.95, 0.45)));
    const trunks = (count, width, fill, base) => {
      for (const i of reihe(0, count)) {
        const x = ((i + r() * 0.8) / count) * w;
        if (Math.abs(x - w * fx) < u * 0.17) continue;
        const t = u * width * (0.6 + r() * 0.9);
        a.add(
          poly(
            [
              [x - t / 2, base],
              [x - t * 0.28, 0],
              [x + t * 0.28, 0],
              [x + t / 2, base],
            ],
            fill,
          ),
        );
        for (const _k of reihe(0, 3)) {
          const y = h * r() * 0.45;
          const dir = r() < 0.5 ? -1 : 1;
          a.add(path(`M${n(x)} ${n(y + u * 0.08)}q${n(dir * u * 0.07)} ${n(-u * 0.02)} ${n(dir * u * (0.08 + r() * 0.08))} ${n(-u * 0.1)}`, "none", `stroke="${fill}" stroke-width="${n(t * 0.14)}" stroke-linecap="round"`));
        }
      }
    };
    trunks(Math.round((w / u) * 12), 0.028, p[3], h * 0.8);
    a.add(
      rect(
        0,
        h * 0.45,
        w,
        h * 0.4,
        a.grad([
          [p[2], 0, 0],
          [p[2], 0.75, 0.5],
          [p[2], 1, 0],
        ]),
      ),
    );
    trunks(Math.round((w / u) * 8), 0.055, p[4], h * 0.9);
    a.ridge(h * 0.8, h * 0.05, p[4], { soft: true });
    const gy = h * 0.815;
    a.add(circle(w * fx + u * 0.07, gy - u * 0.075, u * 0.17, a.glow("#ffcf70", 0.9)));
    a.figure(w * fx, gy, u * 0.19, "#0a0d0c");
    a.add(circle(w * fx + u * 0.07, gy - u * 0.075, u * 0.016, "#fff3c8"));
    trunks(Math.round((w / u) * 4), 0.13, "#070a09", h);
    a.ridge(h * 0.9, h * 0.06, "#070a09", { soft: true });
    for (const _i of reihe(0, 40)) a.add(circle(r() * w, h * (0.35 + r() * 0.55), u * 0.0035, "#ffe58a", `opacity="${n(0.35 + r() * 0.65)}"`));
  },
  wueste(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1], p[2]);
    a.stars(40, 0.2);
    const [x, y, R] = [w * fx, h * 0.42, u * 0.28];
    a.add(circle(x, y, R * 2.4, a.glow(p[3], 0.6)));
    const mask = `m${a.id++}`;
    a.defs.push(`<mask id="${mask}">${rect(0, 0, w, h, "#fff")}${Array.from({ length: 7 }, (_, i) => rect(0, y + R * (0.08 + i * 0.14), w, R * (0.018 + i * 0.012), "#000")).join("")}</mask>`);
    a.add(circle(x, y, R, a.grad([p[3], p[4]]), `mask="url(#${mask})"`));
    a.ridge(h * 0.62, h * 0.12, p[4], { soft: true });
    a.ridge(h * 0.7, h * 0.15, a.grad([p[5], p[1]]), { soft: true });
    const dune = h * 0.8;
    a.add(path(`M0 ${n(dune + h * 0.04)}Q${n(w * 0.35)} ${n(dune - h * 0.07)} ${n(w * 0.7)} ${n(dune + h * 0.02)}T${w} ${n(dune)}V${h}H0Z`, a.grad([p[6], "#170a10"])));
    for (const i of reihe(0, 4)) a.figure(w * (0.18 + i * 0.085), dune - h * 0.014 - i * h * 0.001 + (i - 1.5) ** 2 * h * 0.002, u * (0.075 - i * 0.004), "#170a10");
    a.birds(w * (1 - fx), h * 0.24, u * 0.022, p[1], 3);
    for (const _i of reihe(0, 90)) a.add(circle(r() * w, h * (0.8 + r() * 0.2), u * 0.002, p[3], 'opacity="0.35"'));
  },
  tiefsee(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1], p[2]);
    for (const _i of reihe(0, 7)) {
      const x = r() * w;
      a.add(
        poly(
          [
            [x, -10],
            [x + u * (0.03 + r() * 0.09), -10],
            [x - u * 0.16 + r() * u * 0.2, h],
            [x - u * 0.38, h],
          ],
          a.grad([
            [p[3], 0, 0.28],
            [p[3], 1, 0],
          ]),
        ),
      );
    }
    const [x, y, s] = [w * fx, h * 0.44, u * 0.62];
    a.add(
      path(
        `M${n(x - s * 0.52)} ${n(y)}C${n(x - s * 0.44)} ${n(y - s * 0.27)} ${n(x + s * 0.02)} ${n(y - s * 0.25)} ${n(x + s * 0.27)} ${n(y - s * 0.06)}C${n(x + s * 0.36)} ${n(y)} ${n(x + s * 0.42)} ${n(y - s * 0.02)} ${n(x + s * 0.47)} ${n(y - s * 0.17)}Q${n(x + s * 0.54)} ${n(y - s * 0.08)} ${n(x + s * 0.5)} ${n(y - s * 0.02)}Q${n(x + s * 0.61)} ${n(y - s * 0.01)} ${n(x + s * 0.64)} ${n(y + s * 0.06)}Q${n(x + s * 0.52)} ${n(y + s * 0.06)} ${n(x + s * 0.45)} ${n(y + s * 0.03)}C${n(x + s * 0.28)} ${n(y + s * 0.16)} ${n(x - s * 0.22)} ${n(y + s * 0.2)} ${n(x - s * 0.52)} ${n(y)}Z`,
        p[4],
      ),
    );
    a.add(
      path(
        `M${n(x - s * 0.52)} ${n(y)}C${n(x - s * 0.22)} ${n(y + s * 0.2)} ${n(x + s * 0.2)} ${n(y + s * 0.16)} ${n(x + s * 0.4)} ${n(y + s * 0.06)}C${n(x + s * 0.1)} ${n(y + s * 0.07)} ${n(x - s * 0.24)} ${n(y + s * 0.08)} ${n(x - s * 0.52)} ${n(y)}Z`,
        p[5],
        'opacity="0.8"',
      ),
    );
    a.add(
      path(`M${n(x - s * 0.14)} ${n(y + s * 0.09)}q${n(s * 0.04)} ${n(s * 0.18)} ${n(s * 0.24)} ${n(s * 0.19)}q${n(-s * 0.09)} ${n(-s * 0.08)} ${n(-s * 0.09)} ${n(-s * 0.18)}Z`, p[4]),
      circle(x - s * 0.36, y - s * 0.02, s * 0.015, "#eaf6ff"),
    );
    const [dx, dy] = [x - s * 0.2, h * 0.68];
    a.add(circle(dx, dy, u * 0.07, a.glow("#ffd76a", 0.8)), circle(dx, dy, u * 0.022, "#ffe9a8"), rect(dx - u * 0.035, dy + u * 0.015, u * 0.07, u * 0.04, "#0a1420", `rx="${n(u * 0.02)}"`));
    for (const _i of reihe(0, 70)) {
      const [bx, by, br] = [r() * w, r() * h, u * (0.002 + r() ** 4 * 0.016)];
      a.add(circle(bx, by, br, "none", `stroke="#bfeaff" stroke-width="1.5" opacity="${n(0.2 + r() * 0.5)}"`));
    }
    a.ridge(h * 0.86, h * 0.08, "#041018", { soft: true });
    for (const _i of reihe(0, 30)) {
      const bx = r() * w;
      a.add(
        path(
          `M${n(bx)} ${h}q${n(u * 0.05 * (r() - 0.5))} ${n(-u * 0.1)} ${n(u * 0.03 * (r() - 0.5))} ${n(-u * (0.08 + r() * 0.16))}`,
          "none",
          `stroke="${r() < 0.3 ? p[5] : "#062a2e"}" stroke-width="${n(u * 0.012)}" stroke-linecap="round" opacity="0.9"`,
        ),
      );
    }
  },
  polarlicht(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1]);
    a.stars(200, 0.6);
    for (const k of reihe(0, 3)) {
      const y = h * (0.16 + k * 0.09);
      const d = `M${n(-w * 0.1)} ${n(y + h * 0.1)}C${n(w * 0.25)} ${n(y - h * 0.16 * r())} ${n(w * 0.5)} ${n(y + h * 0.18 * r())} ${n(w * 1.1)} ${n(y - h * 0.08)}`;
      a.add(path(d, "none", `stroke="${p[2 + (k % 2)]}" stroke-width="${n(u * 0.12)}" opacity="0.4" ${a.blur(u * 0.035)}`), path(d, "none", `stroke="${p[2 + (k % 2)]}" stroke-width="${n(u * 0.016)}" opacity="0.7" ${a.blur(u * 0.007)}`));
    }
    a.ridge(h * 0.58, h * 0.3, a.grad([p[4], p[5]]));
    a.ridge(h * 0.72, h * 0.15, p[5]);
    a.ridge(h * 0.8, h * 0.05, a.grad(["#b9c9e8", "#46557c"]), { soft: true });
    const [x, y, s] = [w * fx, h * 0.815, u * 0.17];
    a.add(circle(x, y - s * 0.3, s * 1.3, a.glow("#ffb45a", 0.65)));
    a.add(
      rect(x - s * 0.45, y - s * 0.46, s * 0.9, s * 0.46, "#1a1420"),
      poly(
        [
          [x - s * 0.58, y - s * 0.42],
          [x, y - s * 0.86],
          [x + s * 0.58, y - s * 0.42],
        ],
        "#dfe8f6",
      ),
      poly(
        [
          [x - s * 0.46, y - s * 0.44],
          [x, y - s * 0.76],
          [x + s * 0.46, y - s * 0.44],
        ],
        "#1a1420",
      ),
    );
    a.add(rect(x - s * 0.3, y - s * 0.32, s * 0.2, s * 0.18, "#ffc766"), rect(x + s * 0.1, y - s * 0.32, s * 0.2, s * 0.32, "#ffb04a"), rect(x + s * 0.22, y - s * 0.94, s * 0.1, s * 0.3, "#1a1420"));
    a.pines(h * 0.9, Math.round((w / u) * 7), u * 0.2, "#0a1022", 0.06);
    for (const _i of reihe(0, 90)) a.add(circle(r() * w, r() * h, u * (0.002 + r() * 0.003), "#fff", `opacity="${n(0.3 + r() * 0.6)}"`));
  },
  inseln(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1], p[2]);
    a.orb(w * (fx > 0.5 ? fx - 0.24 : fx + 0.22), h * 0.2, u * 0.08, "#fff8d8", "#fff1b0");
    const cloud = (x, y, s, o) =>
      a.add(
        `<g fill="#fff" opacity="${o}">${[
          [0, 0, 1],
          [0.9, 0.2, 0.7],
          [-0.9, 0.25, 0.65],
          [0.3, -0.45, 0.75],
          [1.6, 0.4, 0.45],
        ]
          .map(([dx, dy, k]) => circle(x + dx * s, y + dy * s, k * s, "#fff"))
          .join("")}${rect(x - s * 1.5, y + s * 0.15, s * 3.4, s * 0.72, "#fff", `rx="${n(s * 0.36)}"`)}</g>`,
      );
    for (const _i of reihe(0, 6)) cloud(r() * w, h * (0.15 + r() * 0.5), u * (0.03 + r() * 0.04), n(0.45 + r() * 0.35));
    const isle = (x, y, s, house) => {
      a.add(
        path(
          `M${n(x - s)} ${n(y)}Q${n(x - s * 0.7)} ${n(y + s * 0.65)} ${n(x - s * 0.1)} ${n(y + s * 1.05)}Q${n(x + s * 0.2)} ${n(y + s * 0.55)} ${n(x + s * 0.55)} ${n(y + s * 0.6)}Q${n(x + s * 0.9)} ${n(y + s * 0.3)} ${n(x + s)} ${n(y)}Z`,
          a.grad([p[3], p[4]]),
        ),
      );
      a.add(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(s * 1.02)}" ry="${n(s * 0.17)}" fill="${p[5]}"/>`);
      for (const _i of reihe(0, 5)) {
        const tx = x + (r() - 0.5) * s * 1.6;
        if (house && Math.abs(tx - x) < s * 0.28) continue;
        a.add(rect(tx - s * 0.015, y - s * 0.22, s * 0.03, s * 0.22, p[4]), circle(tx, y - s * 0.28, s * (0.1 + r() * 0.07), p[6]));
      }
      if (house)
        a.add(
          rect(x - s * 0.18, y - s * 0.3, s * 0.36, s * 0.3, "#f6e4c4"),
          poly(
            [
              [x - s * 0.24, y - s * 0.28],
              [x, y - s * 0.56],
              [x + s * 0.24, y - s * 0.28],
            ],
            "#c9503a",
          ),
          rect(x - s * 0.04, y - s * 0.16, s * 0.09, s * 0.16, "#6a3a28"),
        );
      a.add(path(`M${n(x + s * 0.72)} ${n(y + s * 0.05)}q${n(s * 0.1)} ${n(s * 0.5)} ${n(s * 0.04)} ${n(s * 1.4)}`, "none", `stroke="#dff6ff" stroke-width="${n(s * 0.07)}" opacity="0.75" stroke-linecap="round"`));
    };
    isle(w * fx, h * 0.48, u * 0.27, true);
    isle(w * fx - u * 0.36, h * 0.3, u * 0.1, false);
    isle(w * fx + u * 0.37, h * 0.65, u * 0.13, false);
    const [bx, by, s] = [w * fx + u * 0.27, h * 0.26, u * 0.085];
    a.add(
      path(
        `M${n(bx)} ${n(by - s)}C${n(bx + s * 1.25)} ${n(by - s)} ${n(bx + s * 0.9)} ${n(by + s * 0.55)} ${n(bx + s * 0.22)} ${n(by + s * 0.95)}H${n(bx - s * 0.22)}C${n(bx - s * 0.9)} ${n(by + s * 0.55)} ${n(bx - s * 1.25)} ${n(by - s)} ${n(bx)} ${n(by - s)}Z`,
        "#d8543f",
      ),
      path(
        `M${n(bx)} ${n(by - s)}C${n(bx + s * 0.5)} ${n(by - s * 0.6)} ${n(bx + s * 0.4)} ${n(by + s * 0.5)} ${n(bx)} ${n(by + s * 0.95)}C${n(bx - s * 0.4)} ${n(by + s * 0.5)} ${n(bx - s * 0.5)} ${n(by - s * 0.6)} ${n(bx)} ${n(by - s)}Z`,
        "#f6c453",
      ),
      rect(bx - s * 0.18, by + s * 1.18, s * 0.36, s * 0.27, "#5a3422"),
    );
    cloud(w * 0.12, h * 0.8, u * 0.11, 0.9);
    cloud(w * 0.82, h * 0.86, u * 0.14, 0.95);
    cloud(w * 0.48, h * 0.94, u * 0.16, 1);
  },
  vulkan(a, p, fx) {
    const { w, h, u, r } = a;
    a.sky(p[0], p[1], p[2]);
    const [x, top] = [w * fx, h * 0.38];
    for (const i of reihe(0, 16)) a.add(circle(x + (r() - 0.3) * u * 0.5 + i * u * 0.012, top - i * u * 0.025 - r() * u * 0.08, u * (0.05 + i * 0.008), i % 3 ? "#2a1a1e" : "#43262a", `opacity="0.85" ${a.blur(u * 0.014)}`));
    a.add(circle(x, top, u * 0.42, a.glow(p[3], 0.9)));
    a.ridge(h * 0.68, h * 0.14, p[4]);
    const base = h * 0.82;
    a.add(
      poly(
        [
          [x - u * 0.62, base],
          [x - u * 0.11, top],
          [x - u * 0.04, top + u * 0.028],
          [x + u * 0.05, top - u * 0.005],
          [x + u * 0.12, top + u * 0.012],
          [x + u * 0.64, base],
        ],
        "#1c0d10",
      ),
    );
    const lava = (pts, t) =>
      a.add(
        path(`M${pts.map(([px, py]) => `${n(x + px * u)} ${n(top + py * u)}`).join("L")}`, "none", `stroke="${p[3]}" stroke-width="${n(u * t * 2.4)}" opacity="0.4" stroke-linecap="round" stroke-linejoin="round" ${a.blur(u * 0.01)}`),
        path(`M${pts.map(([px, py]) => `${n(x + px * u)} ${n(top + py * u)}`).join("L")}`, "none", `stroke="${p[5]}" stroke-width="${n(u * t)}" stroke-linecap="round" stroke-linejoin="round"`),
      );
    lava(
      [
        [-0.04, 0.02],
        [-0.07, 0.11],
        [-0.13, 0.17],
        [-0.15, 0.27],
        [-0.25, 0.37],
        [-0.27, 0.5],
      ],
      0.018,
    );
    lava(
      [
        [0.06, 0.02],
        [0.07, 0.1],
        [0.14, 0.2],
        [0.12, 0.3],
        [0.2, 0.42],
      ],
      0.012,
    );
    lava(
      [
        [0, 0.03],
        [0.01, 0.14],
        [-0.03, 0.24],
        [0.02, 0.34],
      ],
      0.008,
    );
    a.add(rect(x - u * 0.1, top - u * 0.004, u * 0.2, u * 0.02, p[5], a.blur(u * 0.008)));
    a.ridge(h * 0.82, h * 0.07, "#10070a");
    for (const _i of reihe(0, 90)) a.add(circle(x + (r() - 0.5) * u * 0.8, top - r() * u * 0.42 + r() * u * 0.1, u * (0.0015 + r() * 0.004), r() < 0.5 ? p[5] : p[3], `opacity="${n(0.4 + r() * 0.6)}"`));
    a.figure(w * fx - u * 0.33, h * 0.88, u * 0.12, "#050203");
  },
};
