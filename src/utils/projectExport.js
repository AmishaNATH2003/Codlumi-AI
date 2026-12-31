import JSZip from "jszip";

export const PROJECT_EXPORT_LIMITS = Object.freeze({ files: 32, path: 180, fileBytes: 262144, totalBytes: 1048576 });
const forbiddenSegment = /[<>:"\\|?*]/u;
const deviceName = /^(?:con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i;
const encoder = new TextEncoder();

function unsafeControl(character) {
  const code = character.codePointAt(0);
  return code < 32 || (code >= 127 && code <= 159) ||
    (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
}

export function validateProjectFiles(files) {
  if (!files || typeof files !== "object" || Array.isArray(files)) {
    throw new Error("No project files are available.");
  }
  const entries = Object.entries(files);
  if (!entries.length || entries.length > PROJECT_EXPORT_LIMITS.files) {
    throw new Error("A project export must contain between 1 and 32 files.");
  }
  const paths = new Set();
  const directories = new Map();
  let bytes = 0;
  for (const [path, source] of entries) {
    if (typeof source !== "string") throw new Error("Only text project files can be exported.");
    const segments = path.split("/");
    if (!path || path.length > PROJECT_EXPORT_LIMITS.path || segments.some(segment =>
      !segment || segment === "." || segment === ".." ||
      forbiddenSegment.test(segment) || Array.from(segment).some(unsafeControl) ||
      segment !== segment.trim() || segment.endsWith(".") ||
      deviceName.test(segment) || segment.toLowerCase() === ".git"
    )) {
      throw new Error("A project filename is unsafe for a ZIP archive. Review the project before exporting.");
    }
    const normalized = path.normalize("NFC").toLowerCase();
    if (paths.has(normalized)) throw new Error("Project contains conflicting filenames.");
    paths.add(normalized);
    for (let index = 1; index < segments.length; index++) {
      const directory = segments.slice(0, index).join("/");
      const key = directory.normalize("NFC").toLowerCase();
      if (directories.has(key) && directories.get(key) !== directory) throw new Error("Project contains conflicting directory names.");
      directories.set(key, directory);
    }
    if (source.length > PROJECT_EXPORT_LIMITS.fileBytes) throw new Error("A project file exceeds the 256 KB export limit.");
    const size = encoder.encode(source).byteLength;
    if (size > PROJECT_EXPORT_LIMITS.fileBytes) throw new Error("A project file exceeds the 256 KB export limit.");
    bytes += size;
    if (bytes > PROJECT_EXPORT_LIMITS.totalBytes) throw new Error("Project exceeds the 1 MB export limit.");
  }
  for (const path of paths) {
    const segments = path.split("/");
    for (let index = 1; index < segments.length; index++) {
      if (paths.has(segments.slice(0, index).join("/"))) throw new Error("A file conflicts with a project directory.");
    }
  }
  return entries;
}

function visibleText(value, maxLength) {
  if (typeof value !== "string") return "";
  return Array.from(value.slice(0, maxLength))
    .filter(character => character === "\n" || character === "\r" || character === "\t" || !unsafeControl(character))
    .join("").trim();
}

function projectName(title) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return "codlumi-" + (slug || "assessment");
}

function localGuidance(language) {
  if (language === "java") return "Open the project folder in a Java IDE. Standalone Java files may require a JDK and a valid main method. Framework-based exercises may need their own build configuration and dependencies.";
  if (language === "sql") return "Use a disposable local database with a compatible SQL dialect. Review the schema, sample data and query before running them. Do not run practice SQL against production data.";
  if (["react", "javascript", "typescript"].includes(language)) return "Open the component files in an existing local React development project. Some exercises are components rather than complete runnable applications and may need a mock API and build configuration.";
  return "Open the project folder in your preferred editor. Review its files and determine which runtime or dependencies are required.";
}

export async function createProjectArchive({ title, description, instructions, language, files }) {
  const entries = validateProjectFiles(files);
  const safeTitle = visibleText(title, 200) || "Codlumi assessment";
  const root = projectName(safeTitle);
  const tasks = Array.isArray(instructions) ? instructions.slice(0, 15).map(item => visibleText(item, 1000)).filter(Boolean) : [];
  const notes = [
    "CODLUMI AI — PROJECT EXPORT",
    "",
    safeTitle,
    "",
    visibleText(description, 4000),
    "",
    "TASKS",
    ...tasks.map((task, index) => `${index + 1}. ${task}`),
    "",
    "CONTINUE LOCALLY",
    localGuidance(language),
    "",
    "This archive contains the current visible editor files, including your edits.",
    "It is a source-code export, not a verified build or test result.",
    "Review all code, configuration and scripts before installing dependencies or running anything.",
    "Remove any secrets you entered in the editor before sharing the archive.",
    "No account credentials, hidden grading data or runtime environment are added.",
    "",
  ].join("\n");
  const zip = new JSZip();
  zip.file(`${root}/CODLUMI-README.txt`, notes);
  for (const [path, source] of entries) {
    zip.file(`${root}/project/${path}`, source);
  }
  const data = await zip.generateAsync({ type: "uint8array", compression: "STORE" });
  return { filename: root + ".zip", data, fileCount: entries.length };
}
