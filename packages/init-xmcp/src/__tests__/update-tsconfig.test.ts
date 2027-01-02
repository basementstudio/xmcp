import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import path from "path";
import fs from "fs-extra";
import os from "os";
import ts from "typescript";
import { updateTsConfig } from "../helpers/update-tsconfig.js";

describe("updateTsConfig", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "xmcp-tsconfig-"));
  });

  afterEach(() => {
    fs.removeSync(tempDir);
  });

  it("merges alias without removing existing config", () => {
    const tsconfigPath = path.join(tempDir, "tsconfig.json");
    fs.writeJsonSync(
      tsconfigPath,
      {
        compilerOptions: {
          strict: true,
          paths: {
            "@app/*": ["./src/*"],
          },
        },
        include: ["src"],
        exclude: ["dist"],
      },
      { spaces: 2 }
    );

    updateTsConfig(tempDir);

    const updated = fs.readJsonSync(tsconfigPath);

    assert.strictEqual(updated.compilerOptions.strict, true);
    assert.deepStrictEqual(updated.compilerOptions.paths["@app/*"], ["./src/*"]);
    assert.deepStrictEqual(updated.compilerOptions.paths["@xmcp/*"], ["./.xmcp/*"]);
    assert.deepStrictEqual(updated.exclude, ["dist"]);
    assert.ok(updated.include.includes("src"));
    assert.ok(updated.include.includes("xmcp-env.d.ts"));
  });

  it("creates compilerOptions and paths when missing", () => {
    const tsconfigPath = path.join(tempDir, "tsconfig.json");
    fs.writeJsonSync(tsconfigPath, { include: ["src"] }, { spaces: 2 });

    updateTsConfig(tempDir);

    const updated = fs.readJsonSync(tsconfigPath);

    assert.deepStrictEqual(updated.compilerOptions.paths["@xmcp/*"], ["./.xmcp/*"]);
    assert.ok(updated.include.includes("xmcp-env.d.ts"));
  });

  describe("without include", () => {
    const write = (files: Record<string, object | string>) => {
      for (const [file, content] of Object.entries(files)) {
        fs.outputFileSync(
          path.join(tempDir, file),
          typeof content === "string" ? content : JSON.stringify(content)
        );
      }
    };

    const compiledFiles = (config: string) => {
      const configPath = path.join(tempDir, config);
      return ts
        .parseJsonConfigFileContent(
          ts.readConfigFile(configPath, ts.sys.readFile).config,
          ts.sys,
          path.dirname(configPath),
          undefined,
          configPath
        )
        .fileNames.map((file) => path.relative(tempDir, file))
        .sort();
    };

    it("keeps the sources of a NestJS project", () => {
      // What `nest new` creates before NestJS 12. The build inherits `include`.
      write({
        "tsconfig.json": { compilerOptions: { outDir: "./dist" } },
        "tsconfig.build.json": {
          extends: "./tsconfig.json",
          exclude: ["node_modules", "test", "dist", "**/*spec.ts"],
        },
        "src/main.ts": "",
        "test/app.e2e-spec.ts": "",
        "xmcp.config.ts": "",
      });

      updateTsConfig(tempDir);

      assert.deepStrictEqual(compiledFiles("tsconfig.build.json"), [
        path.join("src", "main.ts"),
      ]);
      assert.deepStrictEqual(compiledFiles("tsconfig.json"), [
        path.join("src", "main.ts"),
        path.join("test", "app.e2e-spec.ts"),
      ]);
    });

    it("keeps an entry file next to src", () => {
      write({ "tsconfig.json": {}, "index.ts": "", "src/app.ts": "" });

      updateTsConfig(tempDir);

      assert.deepStrictEqual(compiledFiles("tsconfig.json"), [
        "index.ts",
        path.join("src", "app.ts"),
      ]);
    });

    it("compiles src that is added later", () => {
      write({
        "tsconfig.json": {},
        "xmcp.config.ts": "",
        "xmcp-env.d.ts": "",
      });

      updateTsConfig(tempDir);
      write({ "src/index.ts": "" });

      assert.deepStrictEqual(compiledFiles("tsconfig.json"), [
        path.join("src", "index.ts"),
        "xmcp-env.d.ts",
      ]);
    });

    it("keeps an include that comes from extends", () => {
      write({
        "tsconfig.base.json": { include: ["app/src", "types"] },
        "types/global.d.ts": "",
        "scripts/seed.ts": "",
        "app/tsconfig.json": { extends: "../tsconfig.base.json" },
        "app/src/main.ts": "",
        "app/scratch.ts": "",
      });

      updateTsConfig(path.join(tempDir, "app"));

      assert.deepStrictEqual(compiledFiles("app/tsconfig.json"), [
        path.join("app", "src", "main.ts"),
        path.join("types", "global.d.ts"),
      ]);
    });

    it("keeps an inherited include next to files", () => {
      write({
        "tsconfig.base.json": { include: ["src"] },
        "tsconfig.json": {
          extends: "./tsconfig.base.json",
          files: ["types/global.d.ts"],
        },
        "types/global.d.ts": "",
        "src/main.ts": "",
        "xmcp-env.d.ts": "",
      });

      updateTsConfig(tempDir);

      assert.deepStrictEqual(compiledFiles("tsconfig.json"), [
        path.join("src", "main.ts"),
        path.join("types", "global.d.ts"),
        "xmcp-env.d.ts",
      ]);
    });

    it("adds no sources to a config with only files", () => {
      write({
        "tsconfig.json": { files: ["src/main.ts"] },
        "src/main.ts": "",
        "src/scratch.ts": "",
        "xmcp-env.d.ts": "",
      });

      updateTsConfig(tempDir);

      assert.deepStrictEqual(compiledFiles("tsconfig.json"), [
        path.join("src", "main.ts"),
        "xmcp-env.d.ts",
      ]);
    });
  });
});

