import { EntitySchema } from "typeorm"

export interface CategoryShape {
    id: number
    name: string
    parent: unknown
    children: unknown[]
}

export const CategorySchema = new EntitySchema<CategoryShape>({
    name: "Category",
    tableName: "categories",
    tree: { type: "closure-table" },
    columns: {
        id: { type: Number, primary: true, generated: "increment" },
        name: { type: "varchar" },
    },
    relations: {
        parent: { type: "tree-parent", target: "Category", onDelete: "CASCADE" },
        children: { type: "tree-children", target: "Category", cascade: true },
    },
} as any)
