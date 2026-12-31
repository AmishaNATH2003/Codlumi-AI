import { loader } from "@monaco-editor/react";

// Vite prepares the pinned package's existing AMD assets in its public directory.
// The loader uses the same origin for editor scripts, fonts and language workers.
loader.config({ paths: { vs: `${import.meta.env.BASE_URL}codlumi-monaco/0.57.0/vs` } });
