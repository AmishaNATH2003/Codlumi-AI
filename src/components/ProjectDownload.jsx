import { useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";

export default function ProjectDownload({ assessment, challenge, files }) {
  const active = useRef(null);
  const [status, setStatus] = useState({ busy: false, message: "", error: false });

  useEffect(() => () => { active.current = null; }, []);

  async function download() {
    if (active.current) return;
    const request = {};
    active.current = request;
    // Capture the exact visible editor snapshot at the time of the click.
    const snapshot = { ...files };
    setStatus({ busy: true, message: "Preparing ZIP…", error: false });
    try {
      const { createProjectArchive } = await import("../utils/projectExport.js");
      if (active.current !== request) return;
      const archive = await createProjectArchive({
        title: assessment.title,
        description: challenge.description,
        instructions: challenge.instructions,
        language: challenge.language || challenge.technology,
        files: snapshot,
      });
      if (active.current !== request) return;
      const url = URL.createObjectURL(new Blob([archive.data], { type: "application/zip" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = archive.filename;
      try {
        document.body.appendChild(anchor);
        anchor.click();
      }
      finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      setStatus({ busy: false, message: `Download started · ${archive.fileCount} files`, error: false });
    } catch (error) {
      if (active.current === request) setStatus({ busy: false, message: error?.message || "Could not prepare the ZIP. Try again.", error: true });
    } finally {
      if (active.current === request) active.current = null;
    }
  }

  return (
    <div className="cl-project-download">
      <button type="button" onClick={download} disabled={status.busy} className="cl-button cl-project-download-button">
        {status.busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
        {status.busy ? "Preparing…" : "Download project"}
      </button>
      {status.message && <span className={status.error ? "cl-project-download-error" : "cl-project-download-status"} role={status.error ? "alert" : "status"}>{status.message}</span>}
    </div>
  );
}
