import {
    BOOLEANISH,
    COLUMN_TYPE_CONSTRUCTOR_MAP,
    DATEISH,
    INDENT,
    JSONISH,
    NEVER_OMIT_TYPES,
    NUMBERISH,
    OMIT_RULES,
    STRINGISH,
    TsKind,
} from "./constants"
import { EntityOptions, ImportResolver, RenderContext, RendererOptions } from "./types"
import { printObjectLiteral, q } from "./utils/literal"
import { extractRefName, getTargetName, lowerFirst, toPascal } from "./utils/naming"
import { buildExternalImports, defaultImportResolver } from "./utils/refs"

interface ColumnDecorator {
    name: string
    args: string
}

export class EntitySchemaRenderer {
    private readonly importResolver: ImportResolver

    constructor(options: RendererOptions = {}) {
        this.importResolver = options.importResolver ?? defaultImportResolver
    }

    render(schema: unknown): string {
        if (
            schema == null ||
            (typeof schema !== "object" && typeof schema !== "function")
        ) {
            throw new TypeError(
                `EntitySchemaRenderer.render() expects an EntitySchema or options object, got ${typeof schema}`,
            )
        }
        const opts = this.isEntitySchema(schema)
            ? (schema as { options: EntityOptions }).options
            : (schema as EntityOptions)
        if (!opts || typeof opts !== "object") {
            throw new TypeError(
                "EntitySchemaRenderer.render() could not extract valid options from the provided schema",
            )
        }
        const ctx = this.createCtx(opts)
        return this.renderEntity(ctx)
    }

    buildExternalImports(
        schema: { options?: EntityOptions } | EntityOptions,
        options: { importResolver?: ImportResolver; selfClassName?: string } = {},
    ): string {
        return buildExternalImports(schema, {
            importResolver: options.importResolver ?? this.importResolver,
            selfClassName: options.selfClassName,
        })
    }

    private isEntitySchema(value: unknown): value is { options: EntityOptions } {
        return !!value && typeof value === "object" && "options" in value
    }

    private createCtx(opts: EntityOptions): RenderContext {
        return {
            opts,
            indent: 0,
            uses: new Set<string>(),
            extraImports: new Set<string>(),
            isView: !!(opts.expression || opts.type === "view"),
        }
    }

    private renderEntity(ctx: RenderContext): string {
        const className = this.getEntityClassName(ctx.opts)
        const externalImports = this.buildExternalImports(ctx.opts, {
            importResolver: this.importResolver,
            selfClassName: className,
        })
        if (externalImports) ctx.extraImports.add(externalImports)

        const body = this.renderClassBody(ctx, className)
        const importLine = this.renderImports(ctx)

        return [importLine, "", body].join("\n")
    }

    private renderImports(ctx: RenderContext): string {
        const base = Array.from(ctx.uses).sort()
        const extras = Array.from(ctx.extraImports).sort()

        const fromTypeORM = base.length
            ? `import { ${base.join(", ")} } from 'typeorm'`
            : `import { Entity } from 'typeorm'`

        return [fromTypeORM, ...extras].join("\n")
    }

    private addUse(ctx: RenderContext, name: string): void {
        ctx.uses.add(name)
    }

    private renderClassBody(ctx: RenderContext, className: string): string {
        const { opts } = ctx
        const lines: string[] = []

        const entityOrViewDeco = this.renderEntityOrView(ctx)
        if (entityOrViewDeco) lines.push(entityOrViewDeco)

        const classLevelDecorators = [
            ...this.renderTableInheritance(ctx),
            ...this.renderTree(ctx),
            ...this.renderClassLevelIndices(ctx),
            ...this.renderUniques(ctx),
            ...this.renderChecks(ctx),
            ...this.renderExclusions(ctx),
        ]
        lines.push(...classLevelDecorators)

        const baseEntityClassName = this.getBaseEntityClassName(opts)
        const extendsClause = baseEntityClassName ? ` extends ${baseEntityClassName} ` : " "
        lines.push(`export class ${className}${extendsClause}{`)

        const members: string[] = []
        members.push(...this.renderColumns(ctx))
        members.push(...this.renderEmbeddeds(ctx))
        members.push(...this.renderRelations(ctx))
        members.push(...this.renderRelationIds(ctx))

        if (members.length === 0) {
            members.push(INDENT + "// TODO: No columns/relations detected in schema")
        }

        lines.push(members.join("\n\n"))
        lines.push("}")
        return lines.join("\n")
    }

    private getEntityClassName(opts: EntityOptions): string {
        const base =
            (opts.target && (opts.target as { name?: string }).name) ||
            opts.name ||
            opts.tableName ||
            "Entity"
        return toPascal(base)
    }

    private getBaseEntityClassName(opts: EntityOptions): string | undefined {
        return opts?.base ? toPascal(opts?.base) : undefined
    }

    private renderEntityOrView(ctx: RenderContext): string | undefined {
        const opts = ctx.opts

        const o: Record<string, unknown> = {}
        if (opts.tableName) o.name = opts.tableName
        if (opts.schema) o.schema = opts.schema
        if (opts.database) o.database = opts.database
        if (opts.orderBy) o.orderBy = opts.orderBy
        if (opts.synchronize != null) o.synchronize = opts.synchronize

        const isValueObject = opts.type === "value-object"
        if (isValueObject) {
            return `// This schema represents a Value Object and may not have a corresponding table. \n// It can be used as an embedded entity or for other purposes.`
        }

        const isChild = !!opts.discriminatorValue || opts.type === "entity-child"
        if (isChild) {
            this.addUse(ctx, "ChildEntity")
            return opts.discriminatorValue
                ? "@ChildEntity(" + q(opts.discriminatorValue) + ")"
                : "@ChildEntity()"
        }

        const isView = !!opts.expression || opts.type === "view"
        if (isView) {
            this.addUse(ctx, "ViewEntity")
            const v: Record<string, unknown> = { ...o }
            if (opts.expression) v.expression = opts.expression
            if (opts.materialized != null) v.materialized = opts.materialized
            const hasAny = Object.keys(v).length > 0
            return hasAny ? `@ViewEntity(${printObjectLiteral(v)})` : `@ViewEntity()`
        }

        this.addUse(ctx, "Entity")
        const hasAny = Object.keys(o).length > 0
        return hasAny ? `@Entity(${printObjectLiteral(o)})` : `@Entity()`
    }

    private renderTree(ctx: RenderContext): string[] {
        const { opts } = ctx
        const out: string[] = []
        if (opts.tree) {
            this.addUse(ctx, "Tree")
            out.push(
                `@Tree(${q(opts.tree?.type)}, ${printObjectLiteral(opts?.tree?.options)})`,
            )
        }
        if (opts.treeOptions) {
            out.push(`// treeOptions: ${printObjectLiteral(opts.treeOptions)}`)
        }
        return out
    }

    private renderTableInheritance(ctx: RenderContext): string[] {
        const { opts } = ctx
        const out: string[] = []
        if (opts.inheritance) {
            this.addUse(ctx, "TableInheritance")
            const ti = opts.inheritance
            const tiObj: Record<string, unknown> = { pattern: ti.pattern || "STI" }
            if (ti.column) tiObj.column = ti.column
            out.push(`@TableInheritance(${printObjectLiteral(tiObj)})`)
        }
        return out
    }

    private renderClassLevelIndices(ctx: RenderContext): string[] {
        const indices = (ctx.opts.indices || []) as any[]
        const out: string[] = []
        if (!indices.length) return out
        this.addUse(ctx, "Index")
        for (const idx of indices) {
            const cols = idx.columns || []
            const colsExp = "[" + cols.map((c: unknown) => q(String(c))).join(", ") + "]"
            const idxOpts: Record<string, unknown> = {}
            if (idx.unique) idxOpts.unique = true
            if (idx.spatial) idxOpts.spatial = true
            if (idx.fulltext) idxOpts.fulltext = true
            if (idx.where) idxOpts.where = idx.where
            if (idx.synchronize === false) idxOpts.synchronize = false
            out.push(`@Index(${q(idx.name)}, ${colsExp}, ${printObjectLiteral(idxOpts)})`)
        }
        return out
    }

    private renderUniques(ctx: RenderContext): string[] {
        const uniques = (ctx.opts.uniques || []) as any[]
        const out: string[] = []
        if (!uniques.length) return out
        this.addUse(ctx, "Unique")
        for (const u of uniques) {
            const colsExp =
                "[" + (u.columns || []).map((c: unknown) => q(String(c))).join(", ") + "]"
            out.push(`@Unique(${q(u.name)}, ${colsExp})`)
        }
        return out
    }

    private renderChecks(ctx: RenderContext): string[] {
        const checks = (ctx.opts.checks || []) as any[]
        const out: string[] = []
        if (!checks.length) return out
        this.addUse(ctx, "Check")
        for (const c of checks) {
            out.push(`@Check(${q(c.name)}, ${q(c.expression)})`)
        }
        return out
    }

    private renderExclusions(ctx: RenderContext): string[] {
        const ex = (ctx.opts.exclusions || []) as any[]
        const out: string[] = []
        if (!ex.length) return out
        this.addUse(ctx, "Exclusion")
        for (const e of ex) {
            out.push(`@Exclusion(${q(e.name)}, ${q(e.expression)})`)
        }
        return out
    }

    // --- Columns --------------------------------------------------------------

    private renderColumns(ctx: RenderContext): string[] {
        const cols = (ctx.opts.columns || {}) as Record<string, any>
        const out: string[] = []
        const isView = ctx.isView

        for (const [prop, col] of Object.entries(cols)) {
            const lines: string[] = []

            const baseTs = this.tsTypeFromColumn(col)
            const tsKind = this.detectTsKind(baseTs)
            const tsFinal = col?.nullable ? `${baseTs} | null` : baseTs

            if (isView) {
                this.addUse(ctx, "ViewColumn")
                lines.push(INDENT + `@ViewColumn()`)
                lines.push(INDENT + `${prop}!: ${tsFinal};`)
                out.push(lines.join("\n"))
                continue
            }

            const deco = this.columnDecoratorFrom(col, tsKind)
            this.addUse(ctx, deco.name)
            const decoArgs = `(${deco.args || ""})`
            const ro = this.isReadonlyGenerated(col) ? "readonly " : ""

            lines.push(INDENT + `@${deco.name}${decoArgs}`)
            if (!col.primary && col.generated != null && col.generated !== false) {
                this.addUse(ctx, "Generated")
                const genArg = typeof col.generated === "string" ? q(col.generated) : ""
                lines.push(INDENT + `@Generated(${genArg})`)
            }
            if (col.index) {
                this.addUse(ctx, "Index")
                lines.push(INDENT + `@Index()`)
            }

            lines.push(INDENT + `${ro}${prop}!: ${tsFinal};`)
            out.push(lines.join("\n"))
        }

        return out
    }

    private isReadonlyGenerated(col: any): boolean {
        if (!col) return false
        if (col.createDate || col.updateDate || col.deleteDate || col.version) return true
        if (col.generated != null && col.generated !== false) return true
        if (col.asExpression || col.generatedType) return true
        return false
    }

    private columnDecoratorFrom(col: any, tsKind: TsKind | null): ColumnDecorator {
        if (col.createDate) {
            return {
                name: "CreateDateColumn",
                args: printObjectLiteral(this.columnOpts(col, true)),
            }
        }
        if (col.updateDate) {
            return {
                name: "UpdateDateColumn",
                args: printObjectLiteral(this.columnOpts(col, true)),
            }
        }
        if (col.deleteDate) {
            return {
                name: "DeleteDateColumn",
                args: printObjectLiteral(this.columnOpts(col, true)),
            }
        }
        if (col.version) {
            return {
                name: "VersionColumn",
                args: printObjectLiteral(this.columnOpts(col, true)),
            }
        }

        if (col.primary) {
            const gen = col.generated
            if (gen) {
                const arg0 = typeof gen === "string" ? q(gen) : undefined
                const opts = this.columnOpts(col, true)
                if (this.shouldOmitColumnType(col, tsKind)) delete opts.type
                const hasOpts = Object.keys(opts).length > 0
                if (arg0 && hasOpts) {
                    return {
                        name: "PrimaryGeneratedColumn",
                        args: `${arg0}, ${printObjectLiteral(opts)}`,
                    }
                }
                if (arg0) return { name: "PrimaryGeneratedColumn", args: `${arg0}` }
                if (hasOpts) {
                    return {
                        name: "PrimaryGeneratedColumn",
                        args: printObjectLiteral(opts),
                    }
                }
                return { name: "PrimaryGeneratedColumn", args: "" }
            }
            return {
                name: "PrimaryColumn",
                args: printObjectLiteral(this.columnOpts(col, true)),
            }
        }

        const opts = this.columnOpts(col, false)
        if (this.shouldOmitColumnType(col, tsKind)) delete opts.type
        const hasOpts = Object.keys(opts).length > 0
        return {
            name: "Column",
            args: hasOpts ? printObjectLiteral(opts) : "",
        }
    }

    private detectTsKind(tsTypeStr: string): TsKind | null {
        const s = String(tsTypeStr).replace(/\s*\|\s*null\b/g, "").trim()
        if (s === "string") return "string"
        if (s === "boolean") return "boolean"
        if (s === "Date") return "date"
        if (s === "Buffer") return "buffer"
        if (s === "number") return "number"
        return null
    }

    private shouldOmitColumnType(col: any, tsKind: TsKind | null): boolean {
        if (!col || !tsKind) return false
        if (col.enum) return false

        const t = col.type
        if (typeof t === "function") {
            if (t === String && tsKind === "string") return true
            if (t === Boolean && tsKind === "boolean") return true
            if (t === Date && tsKind === "date") return true
            if (t === Buffer && tsKind === "buffer") return true
            if (t === Number && tsKind === "number") {
                if (col.precision != null || col.scale != null) return false
                return true
            }
            return false
        }

        const tl = (t && String(t).toLowerCase()) || ""
        if (!tl) return false
        if (NEVER_OMIT_TYPES.has(tl)) return false

        const rule = OMIT_RULES.find((r) => r.kind === tsKind)
        return !!(rule && rule.types.has(tl))
    }

    private normalizeColumnType(type: unknown): unknown {
        if (typeof type === "function") {
            return COLUMN_TYPE_CONSTRUCTOR_MAP.get(type) || type
        }
        return type
    }

    private columnOpts(col: any, isPrimaryLike = false): Record<string, unknown> {
        const o: Record<string, unknown> = {}
        if (col.name) o.name = col.name
        if (col.type) o.type = this.normalizeColumnType(col.type)
        if (col.length != null) o.length = col.length
        if (col.width != null) o.width = col.width
        if (col.precision != null) o.precision = col.precision
        if (col.scale != null) o.scale = col.scale
        if (col.zerofill) o.zerofill = col.zerofill
        if (col.unsigned) o.unsigned = col.unsigned
        if (col.enum) o.enum = col.enum
        if (col.enumName) o.enumName = col.enumName
        if (col.array) o.array = col.array
        if (col.nullable != null) o.nullable = col.nullable
        if (col.update != null) o.update = col.update
        if (col.insert != null) o.insert = col.insert
        if (col.select != null) o.select = col.select
        if (col.comment) o.comment = col.comment
        if (col.collation) o.collation = col.collation
        if (col.charset) o.charset = col.charset
        if (col.default !== undefined) o.default = col.default
        if (col.onUpdate) o.onUpdate = col.onUpdate
        if (col.asExpression) o.asExpression = col.asExpression
        if (col.generatedType) o.generatedType = col.generatedType
        if (col.transformer) o.transformer = col.transformer
        if (col.unique && !isPrimaryLike) o.unique = true
        if (col.primary && !isPrimaryLike) o.primary = true
        return o
    }

    private tsTypeFromColumn(col: any): string {
        const normalizedType =
            typeof col.type === "function"
                ? COLUMN_TYPE_CONSTRUCTOR_MAP.get(col.type) || col.type
                : col.type
        const t = String(normalizedType || "").toLowerCase()
        const arrayish = col.array === true || t === "simple-array"

        if (col.enum) {
            if (Array.isArray(col.enum)) {
                return (
                    col.enum
                        .map((v: unknown) =>
                            typeof v === "string" ? q(v) : JSON.stringify(v),
                        )
                        .join(" | ") || "string"
                )
            }
            if (typeof col.enum === "object") {
                const ctor = col.enum.constructor
                const ref =
                    extractRefName(col.enum) ??
                    (ctor && ctor.name && ctor.name !== "Object"
                        ? ctor.name
                        : undefined)
                if (ref) return ref
                const values = Object.values(col.enum as Record<string, unknown>)
                return (
                    values
                        .map((v) => (typeof v === "string" ? q(v) : JSON.stringify(v)))
                        .join(" | ") || "string"
                )
            }
            return "string"
        }

        if (NUMBERISH.has(t)) {
            if (t === "bigint" || t === "numeric" || t === "decimal") {
                return "string | number"
            }
            return "number"
        }
        if (BOOLEANISH.has(t)) return "boolean"
        if (DATEISH.has(t)) return "Date"
        if (JSONISH.has(t)) return "any"
        if (STRINGISH.has(t) || !t) return "string"
        if (arrayish) return "any[]"
        return "any"
    }

    // --- Embeddeds ------------------------------------------------------------

    private renderEmbeddeds(ctx: RenderContext): string[] {
        const embs = ctx.opts.embeddeds
        const out: string[] = []
        if (!embs) return out

        this.addUse(ctx, "Column")
        for (const [prop, emb] of Object.entries(embs as Record<string, any>)) {
            const lines: string[] = []
            const typeName = getTargetName(emb.target)
            const opts: Record<string, unknown> = {}
            if (emb.prefix != null) opts.prefix = emb.prefix
            if (emb.array) opts.array = emb.array

            lines.push(
                INDENT +
                    `@Column(() => ${typeName}${
                        Object.keys(opts).length ? `, ${printObjectLiteral(opts)}` : ""
                    })`,
            )
            lines.push(INDENT + `${prop}: ${typeName}${emb.array ? "[]" : ""};`)
            out.push(lines.join("\n"))
        }
        return out
    }

    // --- Relations ------------------------------------------------------------

    private renderRelations(ctx: RenderContext): string[] {
        const rels = (ctx.opts.relations || {}) as Record<string, any>
        const out: string[] = []

        for (const [prop, r0] of Object.entries(rels)) {
            const r = r0 || {}
            const relType = String(r.relationType ?? r.type ?? "").toLowerCase()
            const decName = this.relationDecoratorName(relType)
            this.addUse(ctx, decName)

            const targetName = getTargetName(r.target ?? (r.type && r.type.target))
            const paramName = lowerFirst(targetName)
            const typedParam = `${paramName}: ${targetName}`

            const isLazy = !!r.lazy
            const ts = this.relationTSType(ctx, relType, targetName, isLazy, !!r.nullable)

            const inv = r.inverseSide
            const mustHaveInverse = relType === "one-to-many"
            let inverseLambda: string | undefined

            if (typeof inv === "string") {
                inverseLambda = this.buildTypedInverseLambdaFromPath(inv, paramName, targetName)
            } else if (typeof inv === "function") {
                const typed = this.typeParamInArrowFunction(inv.toString(), targetName)
                if (typed) inverseLambda = typed
                else if (mustHaveInverse) {
                    inverseLambda = `(${typedParam}) => /* TODO: set inverse property on ${targetName} that points to ${this.getEntityClassName(
                        ctx.opts,
                    )}.${prop} */ (undefined as any)`
                }
            } else if (mustHaveInverse) {
                inverseLambda = `(${typedParam}) => /* TODO: set inverse property on ${targetName} that points to ${this.getEntityClassName(
                    ctx.opts,
                )}.${prop} */ (undefined as any)`
            }

            const optsObj: Record<string, unknown> = {}
            const args: string[] = []

            switch (relType) {
                case "tree-children":
                    if (r.cascade != null) optsObj.cascade = r.cascade
                    break
                case "tree-parent":
                    if (r.onDelete) optsObj.onDelete = r.onDelete
                    break
                default:
                    if (r.eager) optsObj.eager = true
                    if (r.cascade != null) optsObj.cascade = r.cascade
                    if (r.onDelete) optsObj.onDelete = r.onDelete
                    if (r.onUpdate) optsObj.onUpdate = r.onUpdate
                    if (r.nullable != null) optsObj.nullable = r.nullable
                    if (r.orphanedRowAction) optsObj.orphanedRowAction = r.orphanedRowAction
                    if (r.deferrable) optsObj.deferrable = r.deferrable

                    args.push(`() => ${targetName}`)
                    if (inverseLambda) args.push(inverseLambda)
                    break
            }

            if (Object.keys(optsObj).length) args.push(printObjectLiteral(optsObj))

            const lines: string[] = []
            lines.push(INDENT + `@${decName}(${args.join(", ")})`)

            if (
                relType !== "one-to-many" &&
                relType !== "tree-children" &&
                relType !== "tree-parent"
            ) {
                if (Array.isArray(r.joinColumns)) {
                    this.addUse(ctx, "JoinColumns")
                    lines.push(
                        INDENT +
                            `@JoinColumns(${
                                r.joinColumns.length > 0
                                    ? printObjectLiteral(r.joinColumns)
                                    : ""
                            })`,
                    )
                } else if (r.joinColumn) {
                    this.addUse(ctx, "JoinColumn")
                    const jcObj = typeof r.joinColumn === "object" ? r.joinColumn : undefined
                    lines.push(
                        INDENT +
                            `@JoinColumn(${
                                jcObj && Object.keys(jcObj).length > 0
                                    ? printObjectLiteral(jcObj)
                                    : ""
                            })`,
                    )
                }
                if (r.joinTable) {
                    this.addUse(ctx, "JoinTable")
                    lines.push(
                        INDENT +
                            `@JoinTable(${
                                Object.keys(r.joinTable || {}).length > 0
                                    ? printObjectLiteral(r.joinTable)
                                    : ""
                            })`,
                    )
                }
            }

            const propToken = r.eager ? "!" : "?"
            lines.push(INDENT + `${prop}${propToken}: ${ts};`)
            out.push(lines.join("\n"))
        }

        return out
    }

    private normalizeInversePathString(s: unknown): string {
        if (s == null) return ""
        let str = String(s).trim()
        str = str.replace(/^\s*\.+/, "").replace(/\.\.+/g, ".")
        return str
    }

    private buildTypedInverseLambdaFromPath(
        path: string,
        paramName: string,
        targetName: string,
    ): string {
        const p = this.normalizeInversePathString(path)
        if (!p) {
            return `(${paramName}: ${targetName}) => /* TODO: set inverse property on ${targetName} */ (undefined as any)`
        }
        const reLeadingParam = new RegExp(`^${paramName}\\??\\.`)
        const expr = p.replace(reLeadingParam, "")
        return `(${paramName}: ${targetName}) => ${paramName}.${expr}`
    }

    private typeParamInArrowFunction(src: string, targetName: string): string | null {
        const m = String(src).match(/^\s*\(?\s*([A-Za-z_$][\w$]*)\s*\)?\s*=>\s*([\s\S]*)$/)
        if (!m) return null
        const param = m[1]
        const body = m[2].trim()
        return `(${param}: ${targetName}) => ${body}`
    }

    private relationDecoratorName(t: string): string {
        switch (String(t)) {
            case "one-to-one":
                return "OneToOne"
            case "one-to-many":
                return "OneToMany"
            case "many-to-one":
                return "ManyToOne"
            case "many-to-many":
                return "ManyToMany"
            case "tree-parent":
                return "TreeParent"
            case "tree-children":
                return "TreeChildren"
            default:
                return "ManyToOne"
        }
    }

    private relationTSType(
        ctx: RenderContext,
        t: string,
        targetName: string,
        lazy: boolean,
        nullable: boolean,
    ): string {
        const rel = String(t).toLowerCase()
        const isMany =
            rel === "one-to-many" || rel === "many-to-many" || rel === "tree-children"

        const base = isMany ? `${targetName}[]` : targetName
        const inner = !isMany && nullable ? `${base} | null` : base

        if (lazy) return `Promise<${inner}>`
        this.addUse(ctx, "Relation")
        return `Relation<${inner}>`
    }

    // --- RelationIds ----------------------------------------------------------

    private renderRelationIds(ctx: RenderContext): string[] {
        const relIds = (ctx.opts.relationIds || {}) as Record<string, any>
        const relations = (ctx.opts.relations || {}) as Record<string, any>
        const out: string[] = []
        const entityName = this.getEntityClassName(ctx.opts)

        if (!relIds || typeof relIds !== "object") return out
        const entries = Object.entries(relIds)
        if (entries.length === 0) return out

        this.addUse(ctx, "RelationId")

        for (const [propName, cfg0] of entries) {
            if (!cfg0) continue
            const cfg = cfg0
            const relName: string | undefined = cfg.relationName
            if (!relName || !relations[relName]) {
                const fallbackLambda = `(it: ${entityName}) => /* TODO: check relationIds['${propName}'].relationName */ (it as any).${
                    relName || "UNKNOWN"
                }`
                out.push(INDENT + `@RelationId(${fallbackLambda})`)
                out.push(INDENT + `${propName}?: ${this.defaultRelationIdTs()};`)
                continue
            }

            const relMeta = relations[relName]
            const relType = String(relMeta.relationType ?? relMeta.type ?? "").toLowerCase()
            const isMany = relType === "one-to-many" || relType === "many-to-many"

            let lambda: string
            if (typeof cfg.queryBuilderFactory === "function") {
                lambda = cfg.queryBuilderFactory.toString()
            } else {
                lambda = `(it: ${entityName}) => it.${relName}`
            }

            const idTs = this.resolveRelationIdTs(ctx, relMeta, relName) || "number"
            const isNullable = !isMany && !!relMeta.nullable
            const ts = isMany ? `${idTs}[]` : isNullable ? `${idTs} | null` : idTs

            const propToken = isMany || isNullable ? "?" : "!"
            out.push(INDENT + `@RelationId(${lambda})`)
            out.push(INDENT + `${propName}${propToken}: ${ts};`)
        }

        return out
    }

    private defaultRelationIdTs(): string {
        return "number | string"
    }

    protected resolveRelationIdTs(
        _ctx: RenderContext,
        _relMeta: Record<string, unknown>,
        _relName: string,
    ): string | null {
        return null
    }
}
