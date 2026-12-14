import {type Kysely, sql} from 'kysely'

export async function up(db: Kysely<any>): Promise<void> {
  await sql`UPDATE "User" SET "email" = 'retrofabrik-ghost@tuerantuer.org' WHERE "id" = 'aGhostUser'`.execute(
    db
  )
  await sql`UPDATE "User" SET "email" = 'retrofabrik-ai@tuerantuer.org', "preferredName" = 'Retrofabrik AI' WHERE "id" = 'parabolAIUser'`.execute(
    db
  )
  await sql`UPDATE "Organization" SET "name" = 'Retrofabrik' WHERE "id" = 'aGhostOrg'`.execute(db)
  await sql`UPDATE "Team" SET "name" = 'Retrofabrik' WHERE "id" = 'aGhostTeam'`.execute(db)
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`UPDATE "User" SET "email" = 'love@parabol.co' WHERE "id" = 'aGhostUser'`.execute(db)
  await sql`UPDATE "User" SET "email" = 'ai-user@parabol.co', "preferredName" = 'Parabol AI' WHERE "id" = 'parabolAIUser'`.execute(
    db
  )
  await sql`UPDATE "Organization" SET "name" = 'Parabol' WHERE "id" = 'aGhostOrg'`.execute(db)
  await sql`UPDATE "Team" SET "name" = 'Parabol' WHERE "id" = 'aGhostTeam'`.execute(db)
}
