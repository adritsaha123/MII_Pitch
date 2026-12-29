export const POSITIONS = {
  operations: { title: "VP Operations", does: "Budget and spending", ready: false },
  recruitment: { title: "VP Recruitment", does: "Interview dashboard", ready: false },
  investments: { title: "VP Investments", does: "The official portfolio", ready: true },
  external: { title: "VP External", does: "Alumni, recruiters and the reunion", ready: false },
  education: { title: "VP Education", does: "Resources and the portfolio challenge", ready: true },
} as const;
export type PositionName = keyof typeof POSITIONS;
export const isPosition = (s: unknown): s is PositionName => typeof s === "string" && Object.hasOwn(POSITIONS, s);
