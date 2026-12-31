import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { createProjectArchive, validateProjectFiles } from "../src/utils/projectExport.js";

const archive = files => createProjectArchive({
  title: "Fix a SQL Query",
  description: "Repair the employee report.",
  instructions: ["Include active employees."],
  language: "sql",
  files,
});

test("ZIP preserves exact editor text and nested project paths", async () => {
  const files = { "report.sql": "SELECT 'नमस्ते';\r\n", "src/nested/README.md": "# Original" };
  const result = await archive(files);
  assert.equal(result.filename, "codlumi-fix-a-sql-query.zip");
  assert.equal(result.fileCount, 2);
  const zip = await JSZip.loadAsync(result.data);
  const root = "codlumi-fix-a-sql-query/";
  for (const [path, code] of Object.entries(files)) {
    assert.equal(await zip.file(root + "project/" + path).async("string"), code);
  }
  const notes = await zip.file(root + "CODLUMI-README.txt").async("string");
  assert.match(notes, /Include active employees/);
  assert.match(notes, /disposable local database/);
  assert.match(notes, /not a verified build/);
  assert.equal(Object.values(zip.files).filter(file => !file.dir).length, 3);
});

test("rejects unsafe extraction paths instead of renaming or dropping them", () => {
  for (const path of ["../secret", "src/../../a.js", "/absolute", "C:/bad", "a\\b", "src//x", "src/./a", "src/..", "nul.txt", "AUX", "COM1.java", "file.", "file ", "evil\0.txt", ".git/hooks/pre-commit", "a/.GIT/config", "a:stream"]) {
    assert.throws(() => validateProjectFiles({ [path]: "x" }), /unsafe/, path);
  }
});

test("rejects case-insensitive, Unicode-normalized and directory collisions", () => {
  for (const files of [
    { "Main.java": "a", "main.java": "b" },
    { "é.txt": "a", "e\u0301.txt": "b" },
    { "src": "a", "src/Main.java": "b" },
    { "SRC": "a", "src/Main.java": "b" },
    { "src/a.java": "a", "SRC/b.java": "b" },
  ]) assert.throws(() => validateProjectFiles(files), /conflict/);
});

test("bounds project file count, filename length and UTF-8 byte sizes", () => {
  assert.throws(() => validateProjectFiles({}), /between/);
  assert.throws(() => validateProjectFiles(Object.fromEntries(Array.from({ length: 33 }, (_, i) => [i + ".txt", "x"]))), /between/);
  assert.throws(() => validateProjectFiles({ ["a".repeat(181)]: "x" }), /unsafe/);
  assert.throws(() => validateProjectFiles({ "a.txt": "é".repeat(131073) }), /256 KB/);
  assert.throws(() => validateProjectFiles(Object.fromEntries(Array.from({ length: 5 }, (_, i) => [i + ".txt", "x".repeat(262144)]))), /1 MB/);
});

test("archive name and notes never overwrite the visible project's README", async () => {
  const output = await createProjectArchive({ title: "../悪意 / My Project", files: { "CODLUMI-README.txt": "My own file", "README.md": "# User README" } });
  assert.equal(output.filename, "codlumi-my-project.zip");
  const zip = await JSZip.loadAsync(output.data);
  assert.equal(await zip.file("codlumi-my-project/project/CODLUMI-README.txt").async("string"), "My own file");
  assert.match(await zip.file("codlumi-my-project/CODLUMI-README.txt").async("string"), /Review all code/);
});

test("exports only explicit project files, never other assessment properties", async () => {
  const output = await createProjectArchive({ title: "Practice", files: { "Main.java": "class Main {}" }, serviceRole: "private-secret", hiddenTests: [{ input: "private-test" }] });
  const zip = await JSZip.loadAsync(output.data);
  const values = Object.values(zip.files).filter(entry => !entry.dir);
  assert.equal(values.length, 2);
  for (const file of values) {
    const text = await file.async("string");
    assert.doesNotMatch(text, /private-secret|private-test/);
  }
});
