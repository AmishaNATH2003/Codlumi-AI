// The default limits remain unchanged. The longer, explicitly selected
// development profile is for private E2B tests, not public release approval.
const profiles = Object.freeze({
  standard: Object.freeze({serviceMs:12000, transportMs:14000, observerMs:15000, socketMs:18000, consoleJobMs:30000}),
  "e2b-development": Object.freeze({serviceMs:50000, transportMs:55000, observerMs:57000, socketMs:60000, consoleJobMs:65000}),
});

export function runtimeDeadlines(profile = "standard") {
  if (typeof profile !== "string" || !Object.hasOwn(profiles, profile)) throw new Error("Invalid runtime deadline profile");
  return profiles[profile];
}
