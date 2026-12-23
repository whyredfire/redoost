export interface Room {
  width: number;
  height: number;
  card: number;
}

const lead = 0.45;

const dwell = (x: number) =>
  x - (0.85 * Math.sin(2 * Math.PI * x)) / (2 * Math.PI);

export const flightAt = (progress: number, count: number) =>
  dwell(progress * (count - 1 + lead) - lead);

export const progressFor = (index: number, count: number) =>
  (index + lead) / (count - 1 + lead);

export const place = (index: number, at: number, room: Room) => {
  const depth = index - at;
  const away = Math.abs(depth);
  const scale = depth > 0 ? 1 / (1 + depth) : 1 + away * 1.6;
  const angle = index * 2.4 + depth * 1.1;
  const spare = Math.max(0, room.width - room.card) / 2;

  return {
    x: Math.cos(angle) * scale * (spare * 0.45 + away * room.width * 0.6),
    y: Math.sin(angle) * scale * (away * room.height * 0.7),
    scale,
    turn: Math.cos(angle) * depth * -22,
    tilt: Math.sin(angle) * depth * 9,
    blur: Math.min(10, Math.max(0, away - 0.12) * 9),
    opacity: Math.max(0, depth > 0 ? 1 - depth * 0.38 : 1 - away * 1.5),
    order: Math.round(100 - depth * 10),
  };
};
