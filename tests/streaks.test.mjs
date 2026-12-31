import {test} from "node:test";
import assert from "node:assert/strict";
import {calculateStreaks} from "../src/utils/streaks.js";
const row = completed_at => ({kind:"assessment",completed_at});
const options = {now:new Date("2026-12-13T12:00:00Z"),timeZone:"Asia/Kolkata"};
test("empty history",()=>{const s=calculateStreaks([],options);assert.equal(s.current,0);assert.equal(s.longest,0);assert.equal(s.days.length,365);assert.equal(s.week.length,7)});
test("duplicates and yesterday grace",()=>{const s=calculateStreaks(["2026-12-10","2026-12-11","2026-12-12","2026-12-12"].map(d=>row(d+"T10:00:00Z")),options);assert.equal(s.current,3);assert.equal(s.longest,3);assert.equal(s.activeDays,3);assert.equal(s.week.at(-2).count,2)});
test("timezone boundary and future exclusion",()=>{const s=calculateStreaks([row("2026-12-12T20:00:00Z"),row("2026-12-14T00:00:00Z")],options);assert.equal(s.today,"2026-12-13");assert.equal(s.current,1);assert.equal(s.activeDays,1)});
test("gap resets current but retains longest",()=>{const s=calculateStreaks([row("2026-12-01T10:00:00Z"),row("2026-12-02T10:00:00Z")],options);assert.equal(s.current,0);assert.equal(s.longest,2)});
