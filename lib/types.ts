export type ImportKind = "entity" | "relation" | "embedded" | "enum"

export interface ResolvedImport {
    path: string
    name: string
}

export interface ImportResolverContext {
    kind: ImportKind
    schemaName?: string
}

export type ImportResolver = (
    name: string,
    ctx: ImportResolverContext,
) => ResolvedImport | string | undefined

export interface RendererOptions {
    importResolver?: ImportResolver
}

export interface RenderContext {
    opts: EntityOptions
    indent: number
    uses: Set<string>
    extraImports: Set<string>
    isView: boolean
}

export type EntityOptions = Record<string, any>
