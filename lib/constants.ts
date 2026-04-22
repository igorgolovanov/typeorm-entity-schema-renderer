export const NEVER_OMIT_TYPES: ReadonlySet<string> = new Set([
    "decimal",
    "numeric",
    "bigint",
    "smallint",
    "tinyint",
    "real",
    "double",
    "double precision",
    "uuid",
    "text",
    "json",
    "jsonb",
    "simple-json",
    "simple-array",
    "citext",
    "timestamptz",
    "timestamp with time zone",
    "date",
    "time",
    "time with time zone",
    "time without time zone",
    "geometry",
    "geography",
    "point",
    "linestring",
    "polygon",
])

export type TsKind = "string" | "number" | "boolean" | "date" | "buffer"

export interface OmitRule {
    kind: TsKind
    types: ReadonlySet<string>
}

export const OMIT_RULES: readonly OmitRule[] = [
    {
        kind: "string",
        types: new Set(["varchar", "character varying", "nvarchar", "varchar2"]),
    },
    { kind: "boolean", types: new Set(["boolean", "bool"]) },
    { kind: "number", types: new Set(["int", "integer"]) },
    {
        kind: "date",
        types: new Set(["timestamp", "timestamp without time zone", "datetime"]),
    },
    { kind: "buffer", types: new Set(["bytea", "blob", "varbinary"]) },
]

export const NUMBERISH: ReadonlySet<string> = new Set([
    "int",
    "integer",
    "smallint",
    "tinyint",
    "mediumint",
    "bigint",
    "float",
    "float4",
    "float8",
    "double",
    "double precision",
    "real",
    "decimal",
    "numeric",
])

export const BOOLEANISH: ReadonlySet<string> = new Set(["bool", "boolean"])

export const DATEISH: ReadonlySet<string> = new Set([
    "date",
    "datetime",
    "timestamp",
    "timestamptz",
    "time",
    "time with time zone",
    "time without time zone",
])

export const STRINGISH: ReadonlySet<string> = new Set([
    "varchar",
    "character varying",
    "char",
    "character",
    "text",
    "uuid",
    "enum",
    "citext",
])

export const JSONISH: ReadonlySet<string> = new Set(["json", "jsonb", "simple-json"])

export const COLUMN_TYPE_CONSTRUCTOR_MAP: ReadonlyMap<unknown, string> = new Map<unknown, string>([
    [String, "varchar"],
    [Number, "integer"],
    [Boolean, "boolean"],
    [Date, "timestamp"],
])

export const MAX_LITERAL_DEPTH = 10

export const INDENT = "  "
