import { Sequelize } from 'sequelize-typescript';

export async function up(database: Sequelize): Promise<void> {
  await database.transaction(async transaction => {
    await database.query(`
CREATE OR REPLACE FUNCTION ob_notification_user() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.status='PENDING' THEN
      INSERT INTO "Notification" ("userId","eventKey",kind,title,body,href,"adminOnly")
      SELECT id,'registration:' || NEW.id,'registration','Member awaiting approval',NEW.name,'/admin',true
      FROM "User" WHERE role='SUPER_ADMIN' AND status='ACTIVE';
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status OR NEW.role IS DISTINCT FROM OLD.role THEN
    INSERT INTO "Notification" ("userId","eventKey",kind,title,body,href)
    VALUES (NEW.id,'account:' || txid_current(),'account',
      CASE WHEN NEW.status='ACTIVE' AND OLD.status='PENDING' THEN 'Your account is approved' ELSE 'Account access updated' END,
      'Your account status is ' || lower(NEW.status::text) || ' and your role is ' || lower(NEW.role::text) || '.', '/profile')
    ON CONFLICT ("userId","eventKey") DO UPDATE SET title=excluded.title,body=excluded.body,"createdAt"=now(),"readAt"=NULL,"pushDone"=false,"pushAttempts"=0,"pushAfter"=now();
  END IF;
  RETURN NEW;
END $$;
`, { transaction });
  });
}

export async function down(database: Sequelize): Promise<void> {
  await database.transaction(async transaction => {
    await database.query(`
CREATE OR REPLACE FUNCTION ob_notification_user() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.status='PENDING' THEN
      INSERT INTO "Notification" ("userId","eventKey",kind,title,body,href,"adminOnly")
      SELECT id,'registration:' || NEW.id,'registration','Member awaiting approval',NEW.name,'/admin',true
      FROM "User" WHERE role='ADMIN' AND status='ACTIVE';
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status OR NEW.role IS DISTINCT FROM OLD.role THEN
    INSERT INTO "Notification" ("userId","eventKey",kind,title,body,href)
    VALUES (NEW.id,'account:' || txid_current(),'account',
      CASE WHEN NEW.status='ACTIVE' AND OLD.status='PENDING' THEN 'Your account is approved' ELSE 'Account access updated' END,
      'Your account status is ' || lower(NEW.status::text) || ' and your role is ' || lower(NEW.role::text) || '.', '/profile')
    ON CONFLICT ("userId","eventKey") DO UPDATE SET title=excluded.title,body=excluded.body,"createdAt"=now(),"readAt"=NULL,"pushDone"=false,"pushAttempts"=0,"pushAfter"=now();
  END IF;
  RETURN NEW;
END $$;
`, { transaction });
  });
}
