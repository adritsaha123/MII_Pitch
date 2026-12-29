import { expect, it } from "vitest";
import { student, workplace } from "./format";
it("treats a class as students until May of its year", () => {
  expect(student(2027, new Date("2026-12-28"))).toBe(true);
  expect(student(2027, new Date("2027-05-02"))).toBe(false);
  expect(student(null)).toBe(false);
});
it("labels only students' workplaces as incoming", () => {
  expect(workplace({ workplace: "KKR", class_year: 2021 })).toBe("KKR");
  expect(workplace({ workplace: "KKR", class_year: 2040 })).toBe("Incoming at KKR");
  expect(workplace({ workplace: null, class_year: 2040 })).toBeNull();
});
