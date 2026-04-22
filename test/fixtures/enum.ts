import { EntitySchema } from "typeorm"

export interface TicketShape {
    id: number
    priority: "low" | "medium" | "high"
}

export const TicketSchema = new EntitySchema<TicketShape>({
    name: "Ticket",
    tableName: "tickets",
    columns: {
        id: { type: Number, primary: true, generated: "increment" },
        priority: {
            type: "enum",
            enum: ["low", "medium", "high"],
            default: "medium",
        },
    },
})
