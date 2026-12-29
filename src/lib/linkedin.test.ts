import { expect, test } from "vitest";
import { profileLink, searchLink } from "./linkedin";
test("a profile address is kept in one form", () => {
  for (const t of ["https://www.linkedin.com/in/sam-poe-test/", "linkedin.com/in/sam-poe-test", "http://uk.linkedin.com/in/sam-poe-test?trk=x", " https://www.linkedin.com/in/sam-poe-test/#about "]) expect(profileLink(t)).toBe("https://www.linkedin.com/in/sam-poe-test");
  expect(profileLink("https://www.linkedin.com/in/jos%C3%A9-diaz")).toBe("https://www.linkedin.com/in/jos%C3%A9-diaz");
  expect(profileLink(" ")).toBe("");
});
test("anything else is refused", () => {
  for (const t of ["javascript:alert(1)", "https://evil.com/linkedin.com/in/x", "https://linkedin.com.evil.com/in/xx", "https://www.linkedin.com/company/mii", "https://evil@linkedin.com/in/xx", "https://www.linkedin.com/in/%", "https://www.linkedin.com/in/a<b>", "https://www.linkedin.com/in/%2e%2e%2f"]) expect(profileLink(t)).toBeNull();
});
test("a search is made of the name", () => expect(searchLink("Sam O’Roe & Co")).toBe("https://www.linkedin.com/search/results/people/?keywords=Sam+O%E2%80%99Roe+%26+Co+University+of+Michigan"));
