import { readFileSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const sourceRoot = join(projectRoot, "src");
const productionExtensions = new Set([".ts", ".tsx", ".css"]);

function collectFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectFiles(path);
    return [path];
  });
}

const sourceFiles = collectFiles(sourceRoot).filter((path) => {
  const relativePath = relative(sourceRoot, path);
  return (
    productionExtensions.has(extname(path)) &&
    !relativePath.includes(".test.") &&
    !relativePath.includes("test\\setup")
  );
});

const source = sourceFiles
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");
const appShell = readFileSync(join(sourceRoot, "components/layout/AppShell.tsx"), "utf8");
const iconButton = readFileSync(join(sourceRoot, "components/primitives/IconButton.tsx"), "utf8");
const navigation = readFileSync(join(sourceRoot, "components/navigation/NavigationRail.tsx"), "utf8");
const mobileNavigation = readFileSync(join(sourceRoot, "components/navigation/MobileNavigation.tsx"), "utf8");
const drawer = readFileSync(join(sourceRoot, "components/layout/IntelligenceDrawer.tsx"), "utf8");
const chart = readFileSync(join(sourceRoot, "components/intelligence/ActivityChart.tsx"), "utf8");
const app = readFileSync(join(sourceRoot, "App.tsx"), "utf8");
const indexHtml = readFileSync(join(projectRoot, "index.html"), "utf8");

const checks = [
  ["skip link precedes the application shell", appShell.includes("Skip to main content")],
  ["main landmark is focusable", /<main[\s\S]*?id="main-content"[\s\S]*?tabIndex=\{-1\}/.test(appShell)],
  ["navigation exposes the current destination", navigation.includes('aria-current={active ? "page" : undefined}') && mobileNavigation.includes('aria-current={active ? "page" : undefined}')],
  ["icon buttons require an accessible label", iconButton.includes("aria-label={label}")],
  ["drawer exposes modal semantics", drawer.includes('role="dialog"') && drawer.includes('aria-modal="true"')],
  ["drawer background is inert", appShell.includes("inert={drawerOpen ? true : undefined}")],
  ["charts provide text alternatives", chart.includes('role="img"') && chart.includes("aria-label={summary}")],
  ["reduced motion is respected", source.includes("prefers-reduced-motion") && source.includes("useReducedMotion")],
  ["offscreen metrics reserve intrinsic space", source.includes("content-visibility") && source.includes("contain-intrinsic-size")],
  ["intelligence is loaded lazily", app.includes("lazy(") && app.includes('import("@/components/intelligence")')],
  ["Lucide provides interface icons", source.includes("from \"lucide-react\"")],
  ["no emoji icons are present", !/[\u{1F300}-\u{1FAFF}]/u.test(source)],
  ["runtime requests use relative api routes", !/(fetch\s*\(\s*["'`]https?:\/\/|\baxios\b|XMLHttpRequest)/i.test(source)],
  ["no raster image elements are used", !/<img\b/i.test(source)],
  ["the HTML shell has no remote asset dependency", !/https?:\/\//i.test(indexHtml)],
];

const failures = checks
  .filter(([, passed]) => !passed)
  .map(([label]) => label);

if (failures.length > 0) {
  console.error("UI contract failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`UI contract passed (${checks.length} checks).`);
for (const [label] of checks) console.log(`✓ ${label}`);
