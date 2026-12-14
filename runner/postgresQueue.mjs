// Accept a trusted PostgreSQL client or pool. Connection provisioning is separate.
export function createPostgresQueue(db) {
  if (!db || typeof db.query !== "function") throw new Error("Database client required");
  return {
    async expire() {
      await db.query("select codlumi_private.expire_execution_jobs()");
    },
    async claim() {
      const { rows } = await db.query("select * from codlumi_private.claim_execution_job()");
      if (!Array.isArray(rows) || rows.length > 1) throw new Error("Invalid claim response");
      return rows[0] ?? null;
    },
    async readGeneratedManifest(id, lease) {
      const {rows} = await db.query("select codlumi_private.read_generated_grading_manifest($1::uuid,$2::uuid) as manifest",[id,lease]);
      if (rows.length !== 1 || !rows[0].manifest) throw new Error("Grading manifest unavailable");
      return rows[0].manifest;
    },
    async finish(id, lease, result) {
      const { rows } = await db.query(
        "select codlumi_private.finish_execution_job($1::uuid, $2::uuid, $3::jsonb) as accepted",
        [id, lease, JSON.stringify(result)]
      );
      return rows.length === 1 && rows[0].accepted === true;
    }
  };
}
