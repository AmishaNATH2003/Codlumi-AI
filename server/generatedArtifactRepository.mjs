// Requires a dedicated trusted publication database connection.
export function createGeneratedArtifactRepository(db) {
  if (typeof db?.query !== "function") throw new Error("Database required");
  return {
    async insert({userId, version, artifact, manifest, verification, metadata = null}) {
      const result = await db.query(
        "insert into codlumi_private.generated_artifacts (user_id, version, artifact, manifest, verification, metadata) values ($1::uuid, $2::integer, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb) returning id",
        [userId, version, JSON.stringify(artifact), JSON.stringify(manifest), JSON.stringify(verification), metadata === null ? null : JSON.stringify(metadata)]
      );
      if (result.rows?.length !== 1 || typeof result.rows[0].id !== "string") throw new Error("Artifact persistence failed");
      return result.rows[0].id;
    }
  };
}
