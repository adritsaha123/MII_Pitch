import { expect, test } from "vitest";
import { signedInId } from "./claims";

const db = (getClaims: () => Promise<unknown>) => ({ auth: { getClaims } }) as never;
test("a checked token gives the person's id", async () => expect(await signedInId(db(async () => ({ data: { claims: { sub: "a" } } })))).toBe("a"));
test("no session counts as signed out", async () => expect(await signedInId(db(async () => ({ data: null })))).toBeNull());
test("a token with a made-up algorithm counts as signed out instead of failing the page", async () =>
  expect(await signedInId(db(async () => { throw new Error("Invalid alg claim"); }))).toBeNull());
