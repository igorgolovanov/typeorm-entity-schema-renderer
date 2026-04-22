import { EntitySchema } from "typeorm"

export interface PostShape {
    id: number
    title: string
    author: unknown
    tags: unknown[]
    cover: unknown
}

export const PostSchema = new EntitySchema<PostShape>({
    name: "Post",
    tableName: "posts",
    columns: {
        id: { type: Number, primary: true, generated: "increment" },
        title: { type: "varchar" },
    },
    relations: {
        author: {
            type: "many-to-one",
            target: "User",
            inverseSide: "posts",
            joinColumn: { name: "author_id" },
            onDelete: "CASCADE",
            nullable: false,
            eager: true,
        },
        tags: {
            type: "many-to-many",
            target: "Tag",
            joinTable: { name: "posts_tags" },
            cascade: true,
        },
        cover: {
            type: "one-to-one",
            target: "Cover",
            joinColumn: true,
            nullable: true,
        },
    },
})

export interface UserShape {
    id: number
    posts: PostShape[]
}

export const UserSchema = new EntitySchema<UserShape>({
    name: "User",
    tableName: "users",
    columns: {
        id: { type: Number, primary: true, generated: "increment" },
    },
    relations: {
        posts: {
            type: "one-to-many",
            target: "Post",
            inverseSide: "author",
            cascade: ["insert"],
        },
    },
})
