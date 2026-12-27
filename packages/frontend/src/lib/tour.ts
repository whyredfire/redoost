type Demos = [number] | [number, number];

export const mobileTour: { title: string; demos: Demos }[] = [
  { title: "Publish", demos: [0] },
  { title: "Version", demos: [1, 2] },
  { title: "Protect", demos: [3, 4] },
  { title: "Automate", demos: [5] },
];

export const nextDemo = (demos: Demos, active: number) =>
  active === demos[0] ? (demos[1] ?? demos[0]) : demos[0];
