import { EntitySchema } from "typeorm"

export interface OrderShape {
    id: number
    code: string
    status: string
    total: string
}

export const OrderSchema = new EntitySchema<OrderShape>({
    name: "Order",
    tableName: "orders",
    columns: {
        id: { type: Number, primary: true, generated: "increment" },
        code: { type: "varchar" },
        status: { type: "varchar" },
        total: { type: "decimal", precision: 12, scale: 2 },
    },
    indices: [
        { name: "idx_orders_status", columns: ["status"] },
        { name: "idx_orders_code_unique", columns: ["code"], unique: true },
    ],
    uniques: [{ name: "uq_orders_code", columns: ["code"] }],
    checks: [{ name: "chk_orders_total_positive", expression: '"total" >= 0' }],
    exclusions: [
        {
            name: "excl_orders_code_status",
            expression: 'USING gist ("code" WITH =, "status" WITH <>)',
        },
    ],
})
