export function toPascal(input: string | undefined | null): string {
    const source = input || "Entity"
    return source
        .replace(/[^a-zA-Z0-9]+/g, " ")
        .split(" ")
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join("")
}

export function lowerFirst(s: string): string {
    return s ? s.charAt(0).toLowerCase() + s.slice(1) : s
}

export function extractRefName(target: unknown): string | undefined {
    if (!target) return undefined
    if (typeof target === "string") return target.trim()
    if (typeof target === "function") {
        const fn = target as Function
        if (fn.prototype && fn.name) return fn.name
        const src = Function.prototype.toString.call(fn)
        const m1 = src.match(/=>\s*([A-Za-z_$][\w$.]*)/)
        if (m1?.[1]) return m1[1].split(".").pop()
        const m2 = src.match(/return\s+([A-Za-z_$][\w$.]*)/)
        if (m2?.[1]) return m2[1].split(".").pop()
    }
    if (typeof target === "object" && target !== null) {
        const maybe = (target as { name?: unknown }).name
        if (typeof maybe === "string") return maybe
    }
    return undefined
}

export function getTargetName(target: unknown): string {
    if (!target) return "UnknownEntity"
    if (typeof target === "object" && target !== null) {
        const opts = (target as { options?: { name?: string } }).options
        if (opts?.name) return toPascal(opts.name)
    }
    if (typeof target === "string") return toPascal(target)
    if (typeof target === "function") {
        const fn = target as Function
        if (fn.prototype && fn.name) return fn.name
        const ref = extractRefName(fn)
        if (ref) return toPascal(ref)
        if (fn.name) return fn.name
    }
    return "UnknownEntity"
}
