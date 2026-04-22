import { defineConfig } from "tsup"

export default defineConfig({
    entry: ["lib/index.ts"],
    format: ["cjs", "esm"],
    outExtension({ format }) {
        return { js: format === "cjs" ? ".cjs" : ".mjs" }
    },
    dts: true,
    sourcemap: true,
    clean: true,
    target: "node18",
    tsconfig: "./tsconfig.build.json",
})
