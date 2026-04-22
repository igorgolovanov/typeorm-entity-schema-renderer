import { EntitySchema } from "typeorm"

export interface AddressShape {
    street: string
    city: string
}

export const AddressSchema = new EntitySchema<AddressShape>({
    name: "Address",
    type: "value-object",
    columns: {
        street: { type: "varchar" },
        city: { type: "varchar" },
    },
} as any)

export interface CustomerShape {
    id: number
    address: AddressShape
    altAddresses: AddressShape[]
}

export const CustomerSchema = new EntitySchema<CustomerShape>({
    name: "Customer",
    tableName: "customers",
    columns: {
        id: { type: Number, primary: true, generated: "increment" },
    },
    embeddeds: {
        address: { target: AddressSchema, prefix: "addr_" },
        altAddresses: { target: AddressSchema, array: true },
    } as any,
})
