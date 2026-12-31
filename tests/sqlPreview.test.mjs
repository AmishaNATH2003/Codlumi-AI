import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { challenges } from "../src/data/challenges.js";
import { executeSqlPreview, validatePreviewQuery } from "../src/utils/sqlPreview.js";

const SQL = await initSqlJs();
const run = query => executeSqlPreview(SQL, query);

test("original SQL report actually returns zero rows", () => {
  assert.deepEqual(run(challenges[2].files["report.sql"]).rows, []);
});
test("corrected SQL report returns employees in salary order", () => {
  const result = run("SELECT e.name, d.name AS department, e.salary FROM employees e JOIN departments d ON e.department_id = d.id WHERE e.status = 'active' ORDER BY e.salary DESC;");
  assert.deepEqual(result.columns, ["name", "department", "salary"]);
  assert.deepEqual(result.rows, [["Neha", "Engineering", "95000"], ["Asha", "Engineering", "80000"]]);
  assert.equal(result.truncated, false);
});
test("supports comments, CTEs, and a semicolon inside a string", () => {
  assert.deepEqual(run("-- preview\nWITH t AS (SELECT 'a;b' AS label) SELECT label FROM t; /* done */").rows, [["a;b"]]);
});
test("rejects writes, metadata commands, and multiple SQL statements", () => {
  for (const sql of ["DELETE FROM employees", "PRAGMA user_version", "SELECT 1; SELECT 2", "SELECT 1; DELETE FROM employees", "WITH x AS (SELECT 1) DELETE FROM employees RETURNING name", "SELECT 1; /* comment */ SELECT 2"]) {
    assert.throws(() => run(sql), undefined, sql);
  }
  assert.deepEqual(run("SELECT COUNT(*) FROM employees").rows, [["3"]]);
});
test("bounds row count, column count, large cells and errors", () => {
  const output = run("WITH RECURSIVE t(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM t WHERE n<150) SELECT n FROM t");
  assert.equal(output.rows.length, 100);
  assert.equal(output.truncated, true);
  assert.throws(() => run("SELECT " + Array(21).fill("1").join(",")), /20 columns/);
  const cell = run("SELECT printf('%0400d',1), NULL, x'0102'");
  assert.equal(cell.rows[0][0].length, 256);
  assert.equal(cell.rows[0][1], null);
  assert.equal(cell.rows[0][2], "[BLOB: 2 bytes]");
  assert.equal(cell.truncated, true);
  assert.throws(() => run("SELECT zeroblob(100000000)"));
  assert.throws(() => run("SELECT missing_column FROM employees"));
});
test("rejects empty, oversized and null-byte queries before execution", () => {
  for (const query of ["", " /* unfinished", "SELECT 1\0", "SELECT " + " ".repeat(16000)]) {
    assert.throws(() => validatePreviewQuery(query));
  }
});
