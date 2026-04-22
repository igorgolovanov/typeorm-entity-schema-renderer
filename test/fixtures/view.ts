import { EntitySchema } from "typeorm"

export interface UserStatsShape {
    userId: number
    postsCount: number
}

export const UserStatsSchema = new EntitySchema<UserStatsShape>({
    name: "UserStats",
    type: "view",
    expression: `SELECT "u"."id" AS "userId", COUNT("p"."id") AS "postsCount"
FROM "users" "u" LEFT JOIN "posts" "p" ON "p"."author_id" = "u"."id"
GROUP BY "u"."id"`,
    materialized: true,
    columns: {
        userId: { type: Number },
        postsCount: { type: Number },
    },
} as any)
