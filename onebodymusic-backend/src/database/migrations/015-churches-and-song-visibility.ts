import { Sequelize } from 'sequelize-typescript';

export async function up(database: Sequelize): Promise<void> {
  await database.transaction(async (transaction) => {
    await database.query(`
CREATE TABLE "Church" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL,
  description text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "Church_slug_format_check" CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE UNIQUE INDEX "Church_slug_key" ON "Church" (slug);
INSERT INTO "Church" (id, name, slug, description) VALUES ('00000000-0000-4000-8000-000000000015', 'OnebodyMusic Community', 'onebodymusic', 'The original OnebodyMusic church community.');

CREATE TABLE "ChurchMembership" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "churchId" uuid NOT NULL REFERENCES "Church"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "userId" uuid NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "ChurchMembership_churchId_userId_key" UNIQUE ("churchId", "userId")
);
CREATE INDEX "ChurchMembership_userId_status_idx" ON "ChurchMembership" ("userId", status);
CREATE INDEX "ChurchMembership_churchId_status_idx" ON "ChurchMembership" ("churchId", status);

-- Keep current active accounts' access to their existing single-church library.
INSERT INTO "ChurchMembership" ("churchId", "userId", status)
SELECT c.id, u.id, 'ACTIVE' FROM "Church" c CROSS JOIN "User" u WHERE c.slug='onebodymusic' AND u.status='ACTIVE';

ALTER TABLE "Song" ADD COLUMN "churchId" uuid DEFAULT '00000000-0000-4000-8000-000000000015' REFERENCES "Church"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Song" ADD COLUMN visibility text NOT NULL DEFAULT 'MEMBERS' CHECK (visibility IN ('PUBLIC', 'MEMBERS'));
UPDATE "Song" s SET "churchId"=c.id FROM "Church" c WHERE c.slug='onebodymusic';
ALTER TABLE "Song" ALTER COLUMN "churchId" SET NOT NULL;
CREATE INDEX "Song_churchId_visibility_createdAt_idx" ON "Song" ("churchId", visibility, "createdAt");
`, { transaction });
  });
}

export async function down(database: Sequelize): Promise<void> {
  await database.transaction(async (transaction) => {
    await database.query(`
DROP INDEX "Song_churchId_visibility_createdAt_idx";
ALTER TABLE "Song" DROP COLUMN visibility, DROP COLUMN "churchId";
DROP TABLE "ChurchMembership";
DROP TABLE "Church";
`, { transaction });
  });
}
