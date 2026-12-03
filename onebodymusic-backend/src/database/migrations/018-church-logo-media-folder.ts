import { Sequelize } from 'sequelize-typescript';

function deliveryConstraint(includeChurches: boolean): string {
  return `ALTER TABLE "MediaAsset" DROP CONSTRAINT "MediaAsset_delivery_check";
    ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_delivery_check" CHECK (
      ("kind"='AUDIO' AND "folder"='onebodymusic/audio' AND "resourceType"='video' AND "deliveryType"='authenticated' AND "format" IN ('mp3','m4a')) OR
      ("kind"='IMAGE' AND "folder" IN ('onebodymusic/artists','onebodymusic/albums','onebodymusic/songs','onebodymusic/profiles'${includeChurches ? ",'onebodymusic/churches'" : ''}) AND "resourceType"='image' AND "deliveryType"='upload' AND "format" IN ('jpg','png','webp'))
    );`;
}

export async function up(database: Sequelize): Promise<void> {
  await database.transaction(async (transaction) => {
    await database.query(deliveryConstraint(true), { transaction });
  });
}

export async function down(database: Sequelize): Promise<void> {
  await database.transaction(async (transaction) => {
    await database.query(`DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM "MediaAsset" WHERE "folder"='onebodymusic/churches') THEN
        RAISE EXCEPTION 'Remove church logos and confirm provider cleanup before reverting church logo media support';
      END IF;
    END $$;
    ${deliveryConstraint(false)}`, { transaction });
  });
}
