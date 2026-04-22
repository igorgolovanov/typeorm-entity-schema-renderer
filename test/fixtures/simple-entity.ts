import { EntitySchema } from "typeorm"

export interface UserShape {
    id: number
    email: string
    name: string | null
    createdAt: Date
    updatedAt: Date
}

export const UserSchema = new EntitySchema<UserShape>({
    name: "User",
    tableName: "users",
    columns: {
        id: { type: Number, primary: true, generated: "increment" },
        email: { type: "varchar", length: 255, unique: true },
        name: { type: "varchar", nullable: true },
        createdAt: { type: "timestamp", createDate: true },
        updatedAt: { type: "timestamp", updateDate: true },
    },
})
