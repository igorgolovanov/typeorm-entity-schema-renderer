import { EntitySchema } from "typeorm"

export interface ContentShape {
    id: number
    kind: string
}

export const ContentSchema = new EntitySchema<ContentShape>({
    name: "Content",
    tableName: "contents",
    inheritance: { pattern: "STI", column: { name: "kind", type: "varchar" } } as any,
    columns: {
        id: { type: Number, primary: true, generated: "increment" },
        kind: { type: "varchar" },
    },
})

export interface ArticleShape extends ContentShape {
    body: string
}

export const ArticleSchema = new EntitySchema<ArticleShape>({
    name: "Article",
    type: "entity-child",
    discriminatorValue: "article",
    columns: {
        body: { type: "text" },
    },
} as any)
