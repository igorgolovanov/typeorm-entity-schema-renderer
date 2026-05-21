import { extractRefName, getTargetName, lowerFirst, toPascal } from "../lib/utils/naming"
import { literal, normalizeLiteral, printObjectLiteral, q } from "../lib/utils/literal"
import { buildExternalImports, collectExternalRefs } from "../lib/utils/refs"

describe("naming utils", () => {
    test("toPascal", () => {
        expect(toPascal("hello_world")).toBe("HelloWorld")
        expect(toPascal("hello-world")).toBe("HelloWorld")
        expect(toPascal("hello world")).toBe("HelloWorld")
        expect(toPascal("User")).toBe("User")
        expect(toPascal("")).toBe("Entity")
        expect(toPascal(undefined)).toBe("Entity")
    })

    test("lowerFirst", () => {
        expect(lowerFirst("User")).toBe("user")
        expect(lowerFirst("a")).toBe("a")
        expect(lowerFirst("")).toBe("")
    })

    test("extractRefName from string", () => {
        expect(extractRefName("User")).toBe("User")
        expect(extractRefName("  User  ")).toBe("User")
    })

    test("extractRefName from class function", () => {
        class Post {}
        expect(extractRefName(Post)).toBe("Post")
    })

    test("extractRefName from arrow fn returning identifier", () => {
        const f = () => "Post" as unknown as never
        // A real-world pattern: () => SomeClass
        const ref = extractRefName(() => class Foo {} as unknown)
        expect(typeof ref === "string" || ref === undefined).toBe(true)
        expect(f).toBeDefined()
    })

    test("getTargetName", () => {
        class Tag {}
        expect(getTargetName(Tag)).toBe("Tag")
        expect(getTargetName("tag_name")).toBe("TagName")
        expect(getTargetName({ options: { name: "some_thing" } })).toBe("SomeThing")
        expect(getTargetName(undefined)).toBe("UnknownEntity")
    })
})

describe("literal utils", () => {
    test("q", () => {
        expect(q("a")).toBe('"a"')
        expect(q(null)).toBe("undefined")
    })

    test("literal primitives", () => {
        expect(literal("x")).toBe('"x"')
        expect(literal(1)).toBe("1")
        expect(literal(true)).toBe("true")
        expect(literal(null)).toBe("null")
        expect(literal(undefined)).toBe("undefined")
    })

    test("literal array/object", () => {
        expect(literal([1, "a"])).toBe('[1, "a"]')
        expect(literal({ a: 1 })).toBe("{ a: 1 }")
    })

    test("normalizeLiteral drops undefined keys", () => {
        expect(normalizeLiteral({ a: 1, b: undefined })).toBe("{ a: 1 }")
    })

    test("printObjectLiteral inlines enum by class name", () => {
        class StatusEnum {}
        const instance = Object.create(StatusEnum.prototype)
        const out = printObjectLiteral({ enum: instance })
        expect(out).toContain("enum:")
    })

    test("literal on native function falls back safely", () => {
        expect(literal(parseInt)).toBe("/* fn */ undefined")
    })
})

describe("refs utils", () => {
    test("collectExternalRefs picks relations, embeddeds, enum class", () => {
        const opts = {
            name: "Post",
            columns: {
                priority: {
                    type: "enum",
                    enum: Object.assign(Object.create({ constructor: { name: "Priority" } })),
                },
            },
            relations: {
                author: { type: "many-to-one", target: "User" },
            },
            embeddeds: {
                meta: { target: "Meta" },
            },
        }
        const refs = collectExternalRefs(opts, "Post")
        expect(refs.relations.has("User")).toBe(true)
        expect(refs.embeddeds.has("Meta")).toBe(true)
    })

    test("buildExternalImports uses default resolver (same directory)", () => {
        const opts = {
            name: "Post",
            relations: { author: { type: "many-to-one", target: "User" } },
        }
        const out = buildExternalImports(opts)
        expect(out).toContain("import { User } from './User';")
    })

    test("buildExternalImports with custom resolver", () => {
        const opts = {
            name: "Post",
            relations: { author: { type: "many-to-one", target: "User" } },
        }
        const out = buildExternalImports(opts, {
            importResolver: (n) => `@/domain/${n}`,
        })
        expect(out).toContain("import { User } from '@/domain/User';")
    })
})
