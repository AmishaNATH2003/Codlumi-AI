import initSqlJs from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm-browser.wasm?url";
import { executeSqlPreview } from "../utils/sqlPreview.js";

// A fresh worker and in-memory database are used for each preview.
const engine = initSqlJs({ locateFile: () => wasmUrl });
engine.then(() => self.postMessage({ type: "ready" })).catch(() =>
  self.postMessage({ type: "error", message: "Could not load the SQL preview engine." })
);
self.onmessage = async ({ data }) => {
  try {
    const SQL = await engine;
    self.postMessage({ type: "result", result: executeSqlPreview(SQL, data.query) });
  } catch (error) {
    self.postMessage({ type: "error", message: String(error?.message || "Query failed.").slice(0, 500) });
  }
};
