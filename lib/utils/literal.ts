import { MAX_LITERAL_DEPTH } from "../constants"
import { extractRefName } from "./naming"

export function q(s: unknown): string {
    return s == null ? "undefined" : JSON.stringify(s)
}

export function literal(value: unknown, depth = 0): string {
    if (value == null) return String(value)
    const t = typeof value
    if (t === "string") return q(value)
    if (t === "number" || t === "boolean") return String(value)
    if (t === "function") {
        const src = Function.prototype.toString.call(value as Function)
        if (src.includes("[native code]")) return "/* fn */ undefined"
        return src.includes("function") || src.includes("=>") ? src : "/* fn */ undefined"
    }
    if (Array.isArray(value)) {
        return `[${value.map((x) => literal(x, depth + 1)).join(", ")}]`
    }
    if (t === "object") return normalizeLiteral(value, depth + 1)
    return "undefined"
}

export function normalizeLiteral(obj: unknown, depth = 0): string {
    if (depth > MAX_LITERAL_DEPTH) return "{ /* max depth exceeded */ }"
    if (obj == null) return "{}"
    if (Array.isArray(obj)) {
        return `[${obj.map((x) => literal(x, depth + 1)).join(", ")}]`
    }
    if (typeof obj !== "object") return String(obj)

    const entries = Object.entries(obj as Record<string, unknown>).filter(
        ([, v]) => v !== undefined,
    )
    const parts: string[] = []
    for (const [k, v] of entries) {
        if (k === "enum" && v && typeof v === "object" && !Array.isArray(v)) {
            const ctor = (v as { constructor?: { name?: string } }).constructor
            const name =
                extractRefName(v) ??
                (ctor && ctor.name && ctor.name !== "Object" ? ctor.name : undefined)
            parts.push(name ? `${k}: ${name}` : `${k}: ${literal(v, depth + 1)}`)
        } else {
            parts.push(`${k}: ${literal(v, depth + 1)}`)
        }
    }
    return `{ ${parts.join(", ")} }`
}

export function printObjectLiteral(obj: unknown): string {
    try {
        return normalizeLiteral(obj)
    } catch (e) {
        // eslint-disable-next-line no-console
        console.error(e)
        return "{ /* unsupported options (non-serializable) */ }"
    }
}
