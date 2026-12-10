import { Sequelize } from 'sequelize-typescript';

const DEFAULT_CHURCH = '00000000-0000-4000-8000-000000000015';

export async function up(database: Sequelize): Promise<void> {
  await database.transaction(async transaction => {
    await database.query(`
ALTER TYPE "enum_User_role" RENAME VALUE 'ADMIN' TO 'SUPER_ADMIN';
ALTER TABLE "ChurchMembership" ADD COLUMN role text NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('MEMBER', 'CHURCH_ADMIN'));

ALTER TABLE "Artist" ADD COLUMN "churchId" uuid;
ALTER TABLE "Album" ADD COLUMN "churchId" uuid;
DROP INDEX "Artist_normalized_name_key";
UPDATE "Artist" SET "churchId"='${DEFAULT_CHURCH}';
UPDATE "Album" SET "churchId"='${DEFAULT_CHURCH}';

CREATE TEMP TABLE "ArtistChurchMap" ("oldId" uuid NOT NULL, "churchId" uuid NOT NULL, "newId" uuid NOT NULL, PRIMARY KEY ("oldId", "churchId")) ON COMMIT DROP;
INSERT INTO "ArtistChurchMap" ("oldId", "churchId", "newId")
SELECT artist_id, church_id, CASE WHEN church_id='${DEFAULT_CHURCH}' THEN artist_id ELSE gen_random_uuid() END
FROM (
  SELECT id AS artist_id, '${DEFAULT_CHURCH}'::uuid AS church_id FROM "Artist"
  UNION SELECT s."artistId", s."churchId" FROM "Song" s
  UNION SELECT fa."artistId", s."churchId" FROM "SongFeaturedArtist" fa JOIN "Song" s ON s.id=fa."songId"
  UNION SELECT a."artistId", s."churchId" FROM "Song" s JOIN "Album" a ON a.id=s."albumId"
) used;
INSERT INTO "Artist" (id, name, biography, "imageUrl", "imagePublicId", "createdAt", "updatedAt", "churchId")
SELECT m."newId", a.name, a.biography, a."imageUrl", a."imagePublicId", a."createdAt", a."updatedAt", m."churchId"
FROM "ArtistChurchMap" m JOIN "Artist" a ON a.id=m."oldId" WHERE m."churchId" <> '${DEFAULT_CHURCH}';
UPDATE "Song" s SET "artistId"=m."newId" FROM "ArtistChurchMap" m WHERE m."oldId"=s."artistId" AND m."churchId"=s."churchId";
UPDATE "SongFeaturedArtist" fa SET "artistId"=m."newId" FROM "Song" s, "ArtistChurchMap" m WHERE s.id=fa."songId" AND m."oldId"=fa."artistId" AND m."churchId"=s."churchId";

CREATE TEMP TABLE "AlbumChurchMap" ("oldId" uuid NOT NULL, "churchId" uuid NOT NULL, "newId" uuid NOT NULL, PRIMARY KEY ("oldId", "churchId")) ON COMMIT DROP;
INSERT INTO "AlbumChurchMap" ("oldId", "churchId", "newId")
SELECT album_id, church_id, CASE WHEN church_id='${DEFAULT_CHURCH}' THEN album_id ELSE gen_random_uuid() END
FROM (
  SELECT id AS album_id, '${DEFAULT_CHURCH}'::uuid AS church_id FROM "Album"
  UNION SELECT s."albumId", s."churchId" FROM "Song" s WHERE s."albumId" IS NOT NULL
) used;
INSERT INTO "Album" (id, title, "artistId", "coverImageUrl", "coverImagePublicId", "releaseYear", "createdAt", "updatedAt", "churchId")
SELECT m."newId", a.title, am."newId", a."coverImageUrl", a."coverImagePublicId", a."releaseYear", a."createdAt", a."updatedAt", m."churchId"
FROM "AlbumChurchMap" m JOIN "Album" a ON a.id=m."oldId"
JOIN "ArtistChurchMap" am ON am."oldId"=a."artistId" AND am."churchId"=m."churchId"
WHERE m."churchId" <> '${DEFAULT_CHURCH}';
UPDATE "Song" s SET "albumId"=m."newId" FROM "AlbumChurchMap" m WHERE s."albumId"=m."oldId" AND s."churchId"=m."churchId";

ALTER TABLE "Artist" ALTER COLUMN "churchId" SET NOT NULL;
ALTER TABLE "Album" ALTER COLUMN "churchId" SET NOT NULL;
ALTER TABLE "Artist" ADD CONSTRAINT "Artist_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Album" ADD CONSTRAINT "Album_churchId_fkey" FOREIGN KEY ("churchId") REFERENCES "Church"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE UNIQUE INDEX "Artist_church_normalized_name_key" ON "Artist" ("churchId", lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))));
CREATE INDEX "Album_church_artist_idx" ON "Album" ("churchId", "artistId");
CREATE INDEX "ChurchMembership_churchId_role_status_idx" ON "ChurchMembership" ("churchId", role, status);
`, { transaction });
  });
}

export async function down(database: Sequelize): Promise<void> {
  throw new Error('Migration 019 clones catalog records across churches and cannot be safely reversed automatically. Restore a database backup taken before this migration instead.');
}
