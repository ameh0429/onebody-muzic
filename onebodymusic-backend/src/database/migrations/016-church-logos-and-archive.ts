import { Sequelize } from 'sequelize-typescript';

export async function up(database: Sequelize): Promise<void> {
  await database.query(`
ALTER TABLE "Church" ADD COLUMN "logoAssetId" uuid REFERENCES "MediaAsset"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Church" ADD COLUMN "logoImageUrl" text;
ALTER TABLE "Church" ADD COLUMN "isArchived" boolean NOT NULL DEFAULT false;
CREATE FUNCTION enforce_church_logo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE asset "MediaAsset"%ROWTYPE;
BEGIN
  IF NEW."logoAssetId" IS NULL THEN
    IF NEW."logoImageUrl" IS NOT NULL THEN RAISE EXCEPTION 'Church logo requires a tracked asset' USING ERRCODE='23514', CONSTRAINT='media_reference_ready'; END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO asset FROM "MediaAsset" WHERE id=NEW."logoAssetId" FOR KEY SHARE;
  IF NOT FOUND OR asset."status" <> 'READY' OR asset."kind" <> 'IMAGE' OR asset."folder" <> 'onebodymusic/churches' OR NEW."logoImageUrl" IS NULL THEN
    RAISE EXCEPTION 'Church logo is not ready or compatible' USING ERRCODE='23514', CONSTRAINT='media_reference_ready';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Church_managed_logo" BEFORE INSERT OR UPDATE OF "logoAssetId", "logoImageUrl" ON "Church" FOR EACH ROW EXECUTE FUNCTION enforce_church_logo();
CREATE FUNCTION protect_church_logo_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status"='READY' AND NEW."status" IS DISTINCT FROM OLD."status" AND EXISTS (SELECT 1 FROM "Church" WHERE "logoAssetId"=OLD.id) THEN
    RAISE EXCEPTION 'Church logo is referenced' USING ERRCODE='23514', CONSTRAINT='media_reference_ready';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "MediaAsset_protect_church_logo" BEFORE UPDATE OF "status" ON "MediaAsset" FOR EACH ROW EXECUTE FUNCTION protect_church_logo_state();
`);
}

export async function down(database: Sequelize): Promise<void> {
  await database.query(`DROP TRIGGER "Church_managed_logo" ON "Church"; DROP FUNCTION enforce_church_logo(); DROP TRIGGER "MediaAsset_protect_church_logo" ON "MediaAsset"; DROP FUNCTION protect_church_logo_state(); ALTER TABLE "Church" DROP COLUMN "isArchived", DROP COLUMN "logoImageUrl", DROP COLUMN "logoAssetId";`);
}
