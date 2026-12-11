import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../lib/auth-rules.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { workspaceRoleForEmail } = await import(
  `data:text/javascript;base64,${Buffer.from(javascript).toString("base64")}`
);

test("workspace role preserves the configured admin and treats other signed-in users as organizers", () => {
  assert.equal(workspaceRoleForEmail(" ADMIN@EXAMPLE.COM ", "admin@example.com"), "admin");
  assert.equal(workspaceRoleForEmail("second@example.com", "admin@example.com, second@example.com"), "admin");
  assert.equal(workspaceRoleForEmail("organizer@example.com", "admin@example.com"), "organizer");
  assert.equal(workspaceRoleForEmail("organizer@example.com", ""), "organizer");
});
