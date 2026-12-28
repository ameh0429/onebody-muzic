import { Sequelize } from 'sequelize-typescript';

const DEFAULT_CHURCH = '00000000-0000-4000-8000-000000000015';

export async function up(database: Sequelize): Promise<void> {
  await database.transaction(async transaction => {
    await database.query(`
ALTER TABLE "Playlist" ADD COLUMN "churchId" uuid;
UPDATE "Playlist" SET "churchId"='${DEFAULT_CHURCH}' WHERE type='REHEARSAL';
DELETE FROM "PlaylistSong" ps USING "Playlist" p, "Song" s
  WHERE p.id=ps."playlistId" AND s.id=ps."songId" AND p.type='REHEARSAL' AND s."churchId"<>p."churchId";
ALTER TABLE "Playlist" ADD CONSTRAINT "Playlist_churchId_fkey"
  FOREIGN KEY ("churchId") REFERENCES "Church"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Playlist" ADD CONSTRAINT "Playlist_type_churchId_check" CHECK (
  (type='PERSONAL' AND "churchId" IS NULL) OR
  (type='REHEARSAL' AND "churchId" IS NOT NULL)
);
CREATE INDEX "Playlist_churchId_type_createdAt_idx" ON "Playlist" ("churchId", type, "createdAt");
`, { transaction });
  });
}

export async function down(database: Sequelize): Promise<void> {
  await database.transaction(async transaction => {
    await database.query(`
DROP INDEX "Playlist_churchId_type_createdAt_idx";
ALTER TABLE "Playlist" DROP CONSTRAINT "Playlist_type_churchId_check";
ALTER TABLE "Playlist" DROP CONSTRAINT "Playlist_churchId_fkey";
ALTER TABLE "Playlist" DROP COLUMN "churchId";
`, { transaction });
  });
}
