import React, { act } from "react";
import { create } from "react-test-renderer";
import { transform } from "sucrase";
import { normalizeReactTree, validateReactPreview } from "../utils/reactPreview.js";

const users = [{ id: 1, name: "Asha" }, { id: 2, name: "Neha" }, { id: 3, name: "Ravi" }];

// This function executes candidate source. It is used only in the opaque-origin
// browser worker. Node tests must call it with trusted developer fixtures only.
export async function runReactPreview(source, scenario) {
  validateReactPreview(source, scenario);
  const previousActFlag = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const pending = [];
  let requests = 0;
  let responded = false;
  let root;
  const response = () => ({
    ok: scenario === "success",
    status: scenario === "success" ? 200 : 503,
    json: async () => {
      if (scenario !== "success") throw new Error("Mock HTTP 503");
      return users.map(user => ({ ...user }));
    },
  });
  const mockFetch = (url, options) => {
    requests += 1;
    if (requests > 10 || url !== "/api/users" || (options?.method && options.method !== "GET")) {
      return Promise.reject(new Error("Only mocked GET /api/users is available."));
    }
    if (responded) return Promise.resolve(response());
    return new Promise(resolve => pending.push(resolve));
  };
  try {
    const code = transform(source, { transforms: ["jsx", "imports"], jsxRuntime: "classic" }).code;
    const module = { exports: {} };
    function requireMock(name) {
      if (name !== "react") throw new Error("Only React imports are supported.");
      return React;
    }
    // Compilation/execution stays in the disposable worker, never the app page.
    const loadComponent = new Function("require", "module", "exports", "fetch", "React", code);
    loadComponent(requireMock, module, module.exports, mockFetch, React);
    const Component = module.exports.default;
    if (typeof Component !== "function") throw new Error("Export a default React function component.");
    await act(async () => { root = create(React.createElement(Component)); });
    const initial = normalizeReactTree(root.toJSON());
    await act(async () => {
      responded = true;
      for (const resolve of pending.splice(0)) resolve(response());
    });
    const settled = normalizeReactTree(root.toJSON());
    return { initial, settled, requests: Math.min(requests, 10) };
  } finally {
    try {
      if (root) await act(async () => { root.unmount(); });
    } finally {
      globalThis.IS_REACT_ACT_ENVIRONMENT = previousActFlag;
    }
  }
}
