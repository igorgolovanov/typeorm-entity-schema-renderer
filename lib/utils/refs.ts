import { EntityOptions, ImportKind, ImportResolver, ResolvedImport } from "../types"
import { extractRefName } from "./naming"

export interface ExternalRefs {
    entities: Set<string>
    relations: Set<string>
    embeddeds: Set<string>
    enums: Set<string>
}

export function collectExternalRefs(
    options: EntityOptions,
    selfClassName: string | undefined,
): ExternalRefs {
    const entities = new Set<string>()
    const relations = new Set<string>()
    const embeddeds = new Set<string>()
    const enums = new Set<string>()

    if (options.base) {
        const baseRef = extractRefName(options.base)
        if (baseRef && baseRef !== selfClassName) entities.add(baseRef)
    }

    if (options.relations) {
        for (const relName of Object.keys(options.relations)) {
            const rel = options.relations[relName]
            const ref = extractRefName(rel?.target ?? rel?.type?.target)
            if (ref && ref !== selfClassName) relations.add(ref)
        }
    }

    const rawEmbeddeds = options.embeddeds
    if (rawEmbeddeds) {
        if (Array.isArray(rawEmbeddeds)) {
            for (const e of rawEmbeddeds) {
                const ref = extractRefName(e?.target)
                if (ref && ref !== selfClassName) embeddeds.add(ref)
            }
        } else if (typeof rawEmbeddeds === "object") {
            for (const key of Object.keys(rawEmbeddeds)) {
                const e = rawEmbeddeds[key]
                const ref = extractRefName(e?.target)
                if (ref && ref !== selfClassName) embeddeds.add(ref)
            }
        }
    }

    if (options.columns) {
        for (const col of Object.values(options.columns) as any[]) {
            if (
                col &&
                col.type === "enum" &&
                col.enum &&
                typeof col.enum === "object" &&
                !Array.isArray(col.enum)
            ) {
                const ctor = (col.enum as { constructor?: { name?: string } }).constructor
                const ref =
                    extractRefName(col.enum) ??
                    (ctor && ctor.name && ctor.name !== "Object" ? ctor.name : undefined)
                if (ref) enums.add(ref)
            }
        }
    }

    return { entities, relations, embeddeds, enums }
}

export interface BuildExternalImportsOptions {
    importResolver?: ImportResolver
    selfClassName?: string
}

export const defaultImportResolver: ImportResolver = (name) => ({
    path: `./${name}`,
    name,
})

export function buildExternalImports(
    schema: { options?: EntityOptions } | EntityOptions,
    options: BuildExternalImportsOptions = {},
): string {
    const opts: EntityOptions =
        (schema as { options?: EntityOptions }).options ?? (schema as EntityOptions)

    const selfClassName =
        options.selfClassName ||
        (opts.target && (opts.target as { name?: string }).name) ||
        opts.name

    const importResolver: ImportResolver = options.importResolver || defaultImportResolver

    const { entities, relations, embeddeds, enums } = collectExternalRefs(opts, selfClassName)
    const byPath = new Map<string, Set<string>>()

    const add = (name: string, kind: ImportKind): void => {
        const resolved = importResolver(name, { kind, schemaName: opts.name })
        if (!resolved) return
        const path = typeof resolved === "string" ? resolved : (resolved as ResolvedImport).path
        const importName =
            typeof resolved === "string"
                ? name
                : (resolved as ResolvedImport).name || name
        if (!byPath.has(path)) byPath.set(path, new Set())
        byPath.get(path)!.add(importName)
    }

    entities.forEach((n) => add(n, "entity"))
    relations.forEach((n) => add(n, "relation"))
    embeddeds.forEach((n) => add(n, "embedded"))
    enums.forEach((n) => add(n, "enum"))

    const lines: string[] = []
    for (const [path, names] of byPath) {
        lines.push(`import { ${[...names].sort().join(", ")} } from '${path}';`)
    }
    lines.sort((a, b) => a.localeCompare(b))
    return lines.join("\n")
}
