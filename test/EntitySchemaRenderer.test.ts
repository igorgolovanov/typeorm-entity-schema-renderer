import { EntitySchemaRenderer } from "../lib"
import { UserSchema as SimpleUser } from "./fixtures/simple-entity"
import { PostSchema, UserSchema as RelUser } from "./fixtures/relations"
import { AddressSchema, CustomerSchema } from "./fixtures/embeddeds"
import { UserStatsSchema } from "./fixtures/view"
import { CategorySchema } from "./fixtures/tree"
import { ArticleSchema, ContentSchema } from "./fixtures/inheritance"
import { OrderSchema } from "./fixtures/indices-uniques-checks"
import { TicketSchema } from "./fixtures/enum"

describe("EntitySchemaRenderer", () => {
    const renderer = new EntitySchemaRenderer()

    it("throws on non-object input", () => {
        expect(() => renderer.render(undefined as any)).toThrow(TypeError)
        expect(() => renderer.render("x" as any)).toThrow(TypeError)
        expect(() => renderer.render(123 as any)).toThrow(TypeError)
    })

    it("throws when options cannot be extracted", () => {
        expect(() => renderer.render({ options: null } as any)).toThrow(TypeError)
    })

    it("renders a simple entity", () => {
        expect(renderer.render(SimpleUser)).toMatchSnapshot()
    })

    it("renders relations (many-to-one, many-to-many, one-to-one)", () => {
        expect(renderer.render(PostSchema)).toMatchSnapshot()
    })

    it("renders one-to-many with typed inverse-side lambda", () => {
        expect(renderer.render(RelUser)).toMatchSnapshot()
    })

    it("renders a value-object schema as a comment block", () => {
        expect(renderer.render(AddressSchema)).toMatchSnapshot()
    })

    it("renders embeddeds with prefix and array", () => {
        expect(renderer.render(CustomerSchema)).toMatchSnapshot()
    })

    it("renders a materialized view with @ViewEntity/@ViewColumn", () => {
        expect(renderer.render(UserStatsSchema)).toMatchSnapshot()
    })

    it("renders tree entities with TreeParent/TreeChildren", () => {
        expect(renderer.render(CategorySchema)).toMatchSnapshot()
    })

    it("renders single-table inheritance parent", () => {
        expect(renderer.render(ContentSchema)).toMatchSnapshot()
    })

    it("renders @ChildEntity with discriminator value", () => {
        expect(renderer.render(ArticleSchema)).toMatchSnapshot()
    })

    it("renders class-level indices/uniques/checks/exclusions", () => {
        expect(renderer.render(OrderSchema)).toMatchSnapshot()
    })

    it("renders enum column as a TS union type", () => {
        expect(renderer.render(TicketSchema)).toMatchSnapshot()
    })

    it("honors a custom importResolver", () => {
        const custom = new EntitySchemaRenderer({
            importResolver: (name, { kind }) => ({
                path: `#${kind}/${name}`,
                name,
            }),
        })
        const out = custom.render(PostSchema)
        expect(out).toContain("from '#relation/User'")
        expect(out).toContain("from '#relation/Tag'")
    })

    it("passes kind \"entity\" for base class references", () => {
        const calls: Array<{ name: string; kind: string }> = []
        const r = new EntitySchemaRenderer({
            importResolver: (name, { kind }) => {
                calls.push({ name, kind })
                return { path: `./${name}`, name }
            },
        })
        r.render({
            name: "Admin",
            tableName: "admins",
            base: "User",
            columns: {
                id: { type: Number, primary: true, generated: "increment" },
            },
        })
        expect(calls).toContainEqual({ name: "User", kind: "entity" })
    })

    it("accepts plain options (not wrapped in EntitySchema)", () => {
        const out = renderer.render({
            name: "Raw",
            tableName: "raw",
            columns: {
                id: { type: Number, primary: true, generated: "increment" },
                value: { type: "text" },
            },
        })
        expect(out).toContain("export class Raw")
        expect(out).toContain('@PrimaryGeneratedColumn("increment")')
        expect(out).toContain("value!: string;")
    })

    describe("tsTypeFromColumn — object-form enum", () => {
        const renderEnum = (col: unknown) =>
            renderer.render({
                name: "Foo",
                tableName: "foo",
                columns: {
                    id: { type: Number, primary: true, generated: "increment" },
                    state: col,
                },
            })

        it("uses .name when col.enum is { name }", () => {
            const out = renderEnum({
                type: "enum",
                enum: { name: "LockReason" },
                enumName: "lock_reason",
            })
            expect(out).toMatch(/state!: LockReason/)
            expect(out).toMatch(/enum: LockReason/)
            expect(out).not.toMatch(/state!: 'LockReason'/)
        })

        it("still works with dynamically-named class instance", () => {
            const C = { LockReason: class {} }.LockReason
            const out = renderEnum({
                type: "enum",
                enum: new C(),
                enumName: "lock_reason",
            })
            expect(out).toMatch(/state!: LockReason/)
        })

        it("falls back to a value union for an anonymous enum-like object", () => {
            const out = renderEnum({
                type: "enum",
                enum: { OFF_TOPIC: "OFF_TOPIC", DUPLICATE: "DUPLICATE" },
                enumName: "lock_reason",
            })
            expect(out).toMatch(/state!: "OFF_TOPIC" \| "DUPLICATE"/)
        })

        it("falls back to literal union when enum is an array", () => {
            const out = renderEnum({
                type: "enum",
                enum: ["A", "B"],
                enumName: "x",
            })
            expect(out).toMatch(/state!: "A" \| "B"/)
        })
    })
})
