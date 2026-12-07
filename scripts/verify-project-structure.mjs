import assert from "node:assert/strict";
import {existsSync,readdirSync,readFileSync} from "node:fs";
import {join} from "node:path";

const root=process.cwd();
const required=[
 "package.json",
 "pnpm-workspace.yaml",
 "apps/web",
 "apps/api",
 "packages/ui",
 "packages/shared",
 "packages/config",
 "database/migrations",
 "database/seeds",
 "scripts",
 "docs/architecture/BOOK-2026.md",
 ".github/workflows/deploy-sookar-main.yml",
 ".github/CODEOWNERS"
];
for(const item of required) assert.ok(existsSync(join(root,item)),`Missing canonical project path: ${item}`);

const migrationDirectory=join(root,"database/migrations");
const migrationFiles=readdirSync(migrationDirectory).filter(name=>name.endsWith(".sql"));
assert.ok(migrationFiles.length>0,"Canonical database migrations directory must not be empty");
for(const name of migrationFiles){
 assert.match(name,/^\d{3}_[a-z0-9][a-z0-9_-]*\.sql$/i,`Migration must use the canonical numeric prefix: ${name}`);
 assert.ok(readFileSync(join(migrationDirectory,name),"utf8").trim().length>0,`Empty migration is not allowed: ${name}`);
}

const codespacesStart=readFileSync(join(root,".devcontainer/start-preview.sh"),"utf8");
const gitignore=readFileSync(join(root,".gitignore"),"utf8");
assert.ok(codespacesStart.includes('chmod 600 "$ENV_FILE"'),"Codespaces secrets must always use private file permissions");
assert.ok(codespacesStart.includes('"\${COMPOSE[@]}" up -d --remove-orphans'),"Codespaces reconnect must use the stable Compose startup path");
assert.ok(!/git\\s+(fetch|pull|merge)/.test(codespacesStart),"Codespaces reconnect must never mutate the checked-out source branch");
assert.ok(!codespacesStart.includes("--build"),"Normal Codespaces reconnect must not force a rebuild");
assert.ok(gitignore.split(/\\r?\\n/).includes(".env.*"),"Local environment and Codespaces secret files must be ignored by Git");

const workflows=readdirSync(join(root,".github/workflows")).filter(name=>/\.ya?ml$/i.test(name));
assert.deepEqual(workflows,["deploy-sookar-main.yml"],"Exactly one canonical GitHub Actions workflow must exist");

const architectureFiles=readdirSync(join(root,"docs/architecture")).filter(name=>/\.(md|mdx)$/i.test(name));
assert.deepEqual(architectureFiles,["BOOK-2026.md"],"Architecture decisions must live in the single canonical book");

const vercelConfig=JSON.parse(readFileSync(join(root,"vercel.json"),"utf8"));
assert.equal(vercelConfig.framework,"nextjs","Vercel preview must use the Next.js framework adapter");
assert.equal("outputDirectory" in vercelConfig,false,"Next.js output directory must remain framework-managed");

const readme=readFileSync(join(root,"README.md"),"utf8");
const book=readFileSync(join(root,"docs/architecture/BOOK-2026.md"),"utf8");
const workflow=readFileSync(join(root,".github/workflows/deploy-sookar-main.yml"),"utf8");
assert.ok(readme.includes("docs/architecture/BOOK-2026.md"),"README must point to the canonical architecture book");
assert.ok(book.includes("`digibile/negar-azin-fadak-platform`"),"Architecture book must name the canonical source repository");
assert.ok(book.includes("`/home/sookar/domains/sookar.ir/negar-platform`"),"Architecture book must name the canonical production root");
assert.ok(workflow.includes("BASE=/home/sookar/domains/sookar.ir/negar-platform"),"Deployment workflow must target the canonical production root");
assert.ok(book.includes("قانون توسعه بدون کپی و قبرستان"),"Architecture book must define the no-duplicate development policy");
assert.ok(book.includes("فقط یک مالک داده"),"Architecture book must enforce one data owner per capability");
console.log("CANONICAL_PROJECT_STRUCTURE_OK");
