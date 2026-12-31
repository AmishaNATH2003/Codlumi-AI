import { challenges } from "../data/challenges.js";

const fixture = challenges[2].files;
export const MAX_QUERY_CHARS = 16000;
const MAX_ROWS = 100;
const MAX_COLUMNS = 20;
const MAX_CELL_CHARS = 256;
const MAX_RESULT_CHARS = 64000;

function skipTrivia(sql) {
  let rest = sql.trimStart();
  while (rest.startsWith("--") || rest.startsWith("/*")) {
    if (rest.startsWith("--")) {
      const newline = rest.indexOf("\n");
      rest = newline < 0 ? "" : rest.slice(newline + 1).trimStart();
    } else {
      const end = rest.indexOf("*/", 2);
      if (end < 0) throw new Error("Unclosed SQL comment.");
      rest = rest.slice(end + 2).trimStart();
    }
  }
  return rest;
}

export function validatePreviewQuery(query) {
  if (typeof query !== "string" || query.length > MAX_QUERY_CHARS || query.includes("\0")) {
    throw new Error("Enter a query of at most 16,000 characters without null bytes.");
  }
  if (!/^(SELECT|WITH)\b/i.test(skipTrivia(query))) {
    throw new Error("Only a single read-only SELECT or WITH query is supported.");
  }
}

export function executeSqlPreview(SQL, query) {
  validatePreviewQuery(query);
  const db = new SQL.Database();
  let iterator;
  try {
    db.run("PRAGMA hard_heap_limit = 8388608; PRAGMA trusted_schema = OFF;");
    db.run(fixture["schema.sql"]);
    db.run(fixture["sample-data.sql"]);
    db.run("PRAGMA query_only = ON;");
    iterator = db.iterateStatements(query);
    const { value: statement, done } = iterator.next();
    if (done || !statement) throw new Error("Enter a SELECT query.");
    if (skipTrivia(iterator.getRemainingSQL())) {
      throw new Error("Only one SQL statement is supported.");
    }
    const columns = statement.getColumnNames();
    if (!columns.length || columns.length > MAX_COLUMNS) {
      throw new Error("Return between 1 and 20 columns.");
    }
    let chars = 0;
    let truncated = false;
    const clip = (value) => {
      if (value === null) return null;
      const text = value instanceof Uint8Array ? `[BLOB: ${value.length} bytes]` : String(value);
      if (text.length > MAX_CELL_CHARS) truncated = true;
      return text.length > MAX_CELL_CHARS ? text.slice(0, MAX_CELL_CHARS - 1) + "…" : text;
    };
    const headers = columns.map(clip);
    chars += headers.reduce((sum, cell) => sum + cell.length, 0);
    const rows = [];
    while (statement.step()) {
      if (rows.length === MAX_ROWS) {
        truncated = true;
        break;
      }
      const row = statement.get().map(clip);
      const rowSize = row.reduce((sum, cell) => sum + (cell?.length || 0), 0);
      if (chars + rowSize > MAX_RESULT_CHARS) {
        truncated = true;
        break;
      }
      rows.push(row);
      chars += rowSize;
    }
    return { columns: headers, rows, truncated };
  } finally {
    try { iterator?.return(); } finally { db.close(); }
  }
}
