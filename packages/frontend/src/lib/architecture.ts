type Point = readonly [x: number, y: number];

type Stop = readonly [row: number, x: number, y: number, z?: number];

export type Flow = "publish" | "open";

export interface Pose {
  turn: number;
  tilt: number;
  spread: number;
  lift: number;
  scale: number;
}

const W = 800;
const D = 220;
const cols = { sites: -300, dashboard: -100, api: 100, files: 300 };

type Col = keyof typeof cols;

interface Row {
  name: string;
  nodes: [Col, string, string][];
  hole?: Col;
}

export const rows: Row[] = [
  {
    name: "People",
    nodes: [
      ["sites", "Visitors", "open the link"],
      ["api", "You", "browser, agent, CI"],
    ],
  },
  {
    name: "Edge",
    nodes: [
      ["sites", "Sites", "*.your-domain"],
      ["api", "App", "dashboard + API"],
      ["files", "Uploads", "signed, direct"],
    ],
  },
  {
    name: "Services",
    nodes: [
      ["sites", "Nginx", "serves sites"],
      ["dashboard", "Dashboard", "static files"],
      ["api", "API", "Rust, axum"],
    ],
    hole: "files",
  },
  {
    name: "Storage",
    nodes: [
      ["api", "Postgres", "who, what, which"],
      ["files", "S3", "compatible storage"],
    ],
  },
];

export const stages: Record<"flat" | "slab" | "layers", Pose> = {
  flat: { turn: 0, tilt: 0, spread: 1, lift: 0, scale: 0.92 },
  slab: { turn: -30, tilt: 60, spread: 1, lift: 0, scale: 0.7 },
  layers: { turn: -30, tilt: 60, spread: 0, lift: 205, scale: 0.98 },
};

const px = (c: Col) => cols[c] + 73;
const PORT = -34;
const BACK = -74;
const FRONT = 74;

const flows: Record<Flow | "dashboard", Stop[][]> = {
  dashboard: [
    [
      [1, cols.api, 0],
      [1, cols.api, BACK],
      [1, px("dashboard"), BACK],
      [1, px("dashboard"), PORT],
      [2, px("dashboard"), PORT],
    ],
  ],
  publish: [
    [
      [0, px("api"), PORT],
      [1, px("api"), PORT],
      [2, px("api"), PORT],
      [3, px("api"), PORT],
    ],
    [
      [0, cols.api, 0],
      [0, cols.api, FRONT],
      [0, px("files"), FRONT],
      [0, px("files"), PORT],
      [1, px("files"), PORT],
      [2, px("files"), PORT],
      [3, px("files"), PORT],
    ],
  ],
  open: [
    [
      [0, px("sites"), PORT],
      [1, px("sites"), PORT],
      [2, px("sites"), PORT],
    ],
    [
      [2, cols.sites, 0],
      [2, cols.sites, BACK],
      [2, cols.api, BACK],
      [2, cols.api, 0],
    ],
    [
      [2, px("api"), PORT],
      [3, px("api"), PORT],
    ],
    [
      [2, px("sites"), PORT],
      [3, px("sites"), PORT],
      [3, px("sites"), FRONT],
      [3, cols.files, FRONT],
      [3, cols.files, 0],
    ],
  ],
};

export type Light = Record<Flow, number>;

export const lit: Record<Flow, Record<string, number>> = {
  publish: { You: 0, App: 1, API: 2, Postgres: 3, Uploads: 7, S3: 9 },
  open: { Visitors: 0, Sites: 1, Nginx: 2, API: 5, Postgres: 6, S3: 10 },
};

const names = ["publish", "open", "dashboard"] as const;

const steps = names.flatMap((flow) =>
  flows[flow]
    .flatMap((points) =>
      points.slice(1).map((to, k) => ({ from: points[k] ?? to, to }))
    )
    .map((step, index) => ({ ...step, flow, index }))
);

const lengthOf = (flow: Flow) =>
  steps.filter((step) => step.flow === flow).length;

const lengths: Light = { publish: lengthOf("publish"), open: lengthOf("open") };

const top = (i: number, x: number) =>
  rows[i]?.nodes.some(([c]) => px(c) === x) ? 18 : 0;

const pair = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

const rounded = (cx: number, cy: number, w: number, h: number, r: number) => {
  const points: Point[] = [];

  const corners = [
    [1, 1, 0],
    [-1, 1, 90],
    [-1, -1, 180],
    [1, -1, 270],
  ] as const;

  for (const [sx, sy, from] of corners) {
    for (let a = 0; a <= 90; a += 15) {
      const t = ((from + a) * Math.PI) / 180;
      points.push([
        cx + sx * (w / 2 - r) + r * Math.cos(t),
        cy + sy * (h / 2 - r) + r * Math.sin(t),
      ]);
    }
  }

  return points;
};

export const draw = (s: Pose, light: Light) => {
  const a = (s.turn * Math.PI) / 180;
  const b = (s.tilt * Math.PI) / 180;
  const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];

  const at = (x: number, y: number, z: number) => {
    const point: Point = [
      s.scale * (x * ca - y * sa),
      s.scale * ((x * sa + y * ca) * cb - z * sb),
    ];

    return point;
  };

  const path = (points: Point[], z: number, close = true) =>
    `M${points.map(([x, y]) => pair(at(x, y, z))).join("L")}${close ? "Z" : ""}`;

  const rowY = (i: number) => (i - 1.5) * D * s.spread;
  const rowZ = (i: number) => (1.5 - i) * s.lift;

  const solid = (
    points: Point[],
    z: number,
    h: number,
    cls: string,
    on = 0
  ) => {
    const glow = `style="--on:${on.toFixed(3)}"`;
    let out = `<path class="${cls}" ${glow} d="${path(points, z)}"/>`;

    for (let k = 1; k < 4; k += 1) {
      out += `<path class="${cls} fill" ${glow} d="${path(points, z + (h * k) / 4)}"/>`;
    }

    return `${out}<path class="${cls}" ${glow} d="${path(points, z + h)}"/>`;
  };

  const text = (
    x: number,
    y: number,
    z: number,
    cls: string,
    value: string
  ) => {
    const o = at(x, y, z);

    return `<text class="${cls}" transform="matrix(${[ca, sa * cb, -sa, ca * cb].map((n) => (n * s.scale).toFixed(4)).join(" ")} ${pair(o)})">${value}</text>`;
  };

  const reached = (flow: Flow | "dashboard", index: number) =>
    flow === "dashboard"
      ? 0
      : Math.min(1, Math.max(0, light[flow] * (lengths[flow] + 1) - index));

  const line = (from: Stop, to: Stop, on: number) => {
    const p = at(
      from[1],
      from[2] + rowY(from[0]),
      rowZ(from[0]) + (from[3] ?? 0)
    );

    const q = at(to[1], to[2] + rowY(to[0]), rowZ(to[0]) + (to[3] ?? 0));

    const tip: Point = [p[0] + (q[0] - p[0]) * on, p[1] + (q[1] - p[1]) * on];

    const rest =
      on < 1 ? `<path class="line" d="M${pair(tip)}L${pair(q)}"/>` : "";

    const done =
      on > 0 ? `<path class="line on" d="M${pair(p)}L${pair(tip)}"/>` : "";

    return rest + done;
  };

  const segments = steps
    .map(({ from, to, flow, index }) => ({
      from,
      to,
      start: reached(flow, index),
      end: reached(flow, index + 1),
    }))
    .toSorted((one, two) => one.start - two.start);

  const drawSlab = (i: number, row: Row) => {
    const [y, z] = [rowY(i), rowZ(i)];
    let out = "";

    out += solid(
      rounded(0, y, W, D, 18 * (1 - s.spread) + 0.1),
      z - 12 * (1 - s.spread),
      12 * (1 - s.spread),
      "slab"
    );

    for (let gx = -W / 2 + 40; gx < W / 2; gx += 40) {
      out += `<path class="grid" d="${path(
        [
          [gx, y - D / 2 + 3],
          [gx, y + D / 2 - 3],
        ],
        z,
        false
      )}"/>`;
    }

    for (let gy = -80; gy < D / 2; gy += 40) {
      out += `<path class="grid" d="${path(
        [
          [-W / 2 + 3, y + gy],
          [W / 2 - 3, y + gy],
        ],
        z,
        false
      )}"/>`;
    }

    out += text(-W / 2 + 20, y + D / 2 - 14, z, "layer", row.name);

    if (row.hole !== undefined) {
      out += `<path class="hole" style="--on:${reached("publish", 8).toFixed(3)}" d="${path(rounded(cols[row.hole], y, 172, 112, 14), z)}"/>`;
      out += text(cols[row.hole] - 72, y + 6, z, "sub", "nothing here,");
      out += text(cols[row.hole] - 72, y + 28, z, "sub", "on purpose");
    }

    return out;
  };

  const drawNodes = (i: number, row: Row) => {
    const [y, z] = [rowY(i), rowZ(i)];
    let out = "";

    for (const [c, name, sub] of row.nodes) {
      const on = Math.max(
        reached("publish", lit.publish[name] ?? Infinity),
        reached("open", lit.open[name] ?? Infinity)
      );

      out += solid(rounded(cols[c], y, 172, 112, 14), z, 18, "node", on);
      out += text(cols[c] - 72, y + 8, z + 18, "name", name);
      out += text(cols[c] - 72, y + 34, z + 18, "sub", sub);
    }

    return out;
  };

  const drawPorts = (i: number) => {
    const [y, z] = [rowY(i), rowZ(i)];
    let out = "";

    const ports = new Map<number, [number, number]>();

    for (const { from, to, start, end } of segments) {
      for (const [p, on] of [
        [from, start],
        [to, end],
      ] as const) {
        if (p[0] === i && from[0] !== to[0]) {
          ports.set(p[1], [p[2], Math.max(on, ports.get(p[1])?.[1] ?? 0)]);
        }
      }
    }

    for (const [x, [py, on]] of ports) {
      out += `<path class="port" style="--on:${on.toFixed(3)}" d="${path(rounded(x, y + py, 13, 13, 6.4), z + top(i, x))}"/>`;
    }

    return out;
  };

  let out = solid(
    rounded(0, 0, W, 4 * D * s.spread + D * (1 - s.spread), 18),
    -1.5 * s.lift - 12,
    12 * s.spread,
    "slab"
  );

  for (const [i, row] of [...rows.entries()].toReversed()) {
    out += drawSlab(i, row);

    for (const { from, to, start } of segments) {
      if (from[0] === i && to[0] === i) {
        out += line(from, to, start);
      }
    }

    out += drawNodes(i, row) + drawPorts(i);

    for (const { from, to, start } of segments) {
      if (from[0] === i - 1 && to[0] === i) {
        out += line(from, [to[0], to[1], to[2], top(i, to[1])], start);
      }
    }
  }

  if (s.spread > 0) {
    out += `<g opacity="${s.spread.toFixed(2)}">`;

    for (const { from, to, start } of segments) {
      if (from[0] !== to[0]) {
        out += line(
          [from[0], from[1], from[2], top(from[0], from[1])],
          [to[0], to[1], to[2], top(to[0], to[1])],
          start
        );
      }
    }

    out += "</g>";
  }

  return out;
};
