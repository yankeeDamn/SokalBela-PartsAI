import { cp, mkdir, mkdtemp, rename, rm, symlink } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const root = process.cwd(),
  stage = await mkdtemp(join(root, ".public-pilot-"));
try {
  for (const path of [
    "package.json",
    "package-lock.json",
    "next.config.ts",
    "tsconfig.json",
    "src/lib/env.ts",
    "src/modules/search",
    "src/app/layout.tsx",
    "src/app/page.tsx",
    "src/app/icon.svg",
    "src/app/globals.css",
    "src/app/experience.css",
    "src/components/experience",
    "src/app/privacy",
    "src/app/terms",
    "src/app/pilot",
    "src/components/Catalogue.tsx",
    "src/components/Enquiry.tsx",
    "src/components/Identity.tsx",
    "src/components/pilot/Forms.tsx",
    "public/templates",
    "public/media",
  ]) {
    await mkdir(join(stage, path, ".."), { recursive: true });
    await cp(join(root, path), join(stage, path), {
      recursive: true,
      filter: (p) => !p.endsWith(".test.ts"),
    });
  }
  await symlink(join(root, "node_modules"), join(stage, "node_modules"), "dir");
  const result = spawnSync(
    process.execPath,
    [join(root, "node_modules/next/dist/bin/next"), "build"],
    {
      cwd: stage,
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_PUBLIC_PILOT_ONLY: "1",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  if (result.status !== 0) throw Error("Public pilot build failed");
  await rm(join(root, "out"), { recursive: true, force: true });
  await rename(join(stage, "out"), join(root, "out"));
} finally {
  await rm(stage, { recursive: true, force: true });
}
