import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const srcDir = path.join(root, "src");

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(jsx?|tsx?)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walk(srcDir).map((f) => path.relative(root, f).replace(/\\/g, "/"));
const tabs = files
  .filter((f) => /src\/features\/[^/]+\/.*Tab\.jsx$/.test(f))
  .map((f) => ({ name: path.basename(f, path.extname(f)), path: f }));
const settings_panels = files
  .filter((f) => f.startsWith("src/features/settings/"))
  .map((f) => ({ name: path.basename(f, path.extname(f)), path: f }));
const desktop_modules = files
  .filter((f) => f.startsWith("src/desktop/"))
  .map((f) => ({ name: path.basename(f, path.extname(f)), path: f }));
const services = files.filter((f) => f.startsWith("src/services/"));

const payload = {
  generated_at: new Date().toISOString(),
  shell: "DesktopApp (Desktop OS UI)",
  tabs,
  settings_panels,
  desktop_modules,
  services,
};

const outFile = path.join(srcDir, "desktop", "ui-map.generated.json");
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), "utf8");
console.log(`Scanned ${files.length} files -> ${path.relative(root, outFile)}`);

const apiUrl = String(process.env.D1_API_URL || "").trim().replace(/\/+$/, "");
if (apiUrl) {
  const res = await fetch(`${apiUrl}/api/system-map/ui`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  console.log(`Synced UI map to ${apiUrl}/api/system-map/ui -> HTTP ${res.status}`);
}
