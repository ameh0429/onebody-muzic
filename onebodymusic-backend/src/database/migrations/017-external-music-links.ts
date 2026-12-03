import { Sequelize } from 'sequelize-typescript';

export async function up(database: Sequelize): Promise<void> {
  await database.query(`
ALTER TABLE "Song" ALTER COLUMN "audioPublicId" DROP NOT NULL;
ALTER TABLE "Song" ALTER COLUMN "audioResourceType" DROP NOT NULL;
ALTER TABLE "Song" ADD COLUMN "audioSource" text NOT NULL DEFAULT 'UPLOAD';
ALTER TABLE "Song" ADD COLUMN "externalProvider" text;
ALTER TABLE "Song" ADD COLUMN "externalUrl" text;
ALTER TABLE "Song" ADD COLUMN "externalId" text;
ALTER TABLE "Song" ADD CONSTRAINT "Song_audioSource_check" CHECK ("audioSource" IN ('UPLOAD', 'PLATFORM'));
ALTER TABLE "Song" ADD CONSTRAINT "Song_externalProvider_check" CHECK ("externalProvider" IS NULL OR "externalProvider" IN ('YOUTUBE', 'SPOTIFY', 'AUDIOMACK'));
ALTER TABLE "Song" ADD CONSTRAINT "Song_audioSource_fields_check" CHECK (
  ("audioSource" = 'UPLOAD' AND "externalProvider" IS NULL AND "externalUrl" IS NULL AND "externalId" IS NULL)
  OR
  ("audioSource" = 'PLATFORM' AND "audioAssetId" IS NULL AND "audioPublicId" IS NULL AND "audioResourceType" IS NULL AND "externalProvider" IS NOT NULL AND "externalUrl" IS NOT NULL AND "externalId" IS NOT NULL)
);
`);
}

export async function down(database: Sequelize): Promise<void> {
  await database.query(`
ALTER TABLE "Song" DROP CONSTRAINT "Song_audioSource_fields_check";
ALTER TABLE "Song" DROP CONSTRAINT "Song_externalProvider_check";
ALTER TABLE "Song" DROP CONSTRAINT "Song_audioSource_check";
ALTER TABLE "Song" DROP COLUMN "externalId", DROP COLUMN "externalUrl", DROP COLUMN "externalProvider", DROP COLUMN "audioSource";
ALTER TABLE "Song" ALTER COLUMN "audioPublicId" SET NOT NULL;
ALTER TABLE "Song" ALTER COLUMN "audioResourceType" SET NOT NULL;
`);
}
