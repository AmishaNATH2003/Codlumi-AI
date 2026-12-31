export function createGeneratedArtifactReader(db) {
  if (typeof db?.query !== "function") throw new Error("Database required");
  return async function read(userId, artifactId) {
    const result = await db.query(
      "select codlumi_private.read_generated_artifact($1::uuid,$2::uuid) as artifact",
      [userId, artifactId]
    );
    if (result.rows?.length !== 1) throw new Error("Artifact lookup failed");
    return result.rows[0].artifact ?? null;
  };
}
