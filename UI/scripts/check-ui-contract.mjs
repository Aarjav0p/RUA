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
const globalCss = readFileSync(join(sourceRoot, "styles/globals.css"), "utf8");
const appEntry = readFileSync(join(sourceRoot, "main.tsx"), "utf8");
const appHeader = readFileSync(join(sourceRoot, "components/layout/AppHeader.tsx"), "utf8");
const messageThread = readFileSync(join(sourceRoot, "components/conversation/MessageThread.tsx"), "utf8");
const modelCard = readFileSync(join(sourceRoot, "components/intelligence/ModelCard.tsx"), "utf8");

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
  ["Orbital Ops launch blue is the primary token", globalCss.includes("--primary: #3b82f6")],
  ["Orbital Ops signal orange is available", globalCss.includes("--attention: #ea580c")],
  ["Orbital Ops panels are opaque", globalCss.includes("--surface: #1e1e23") && !globalCss.includes("backdrop-filter: blur(18px)")],
  ["Orbital Ops fonts are self-hosted", appEntry.includes("@fontsource/exo/latin-500.css") && appEntry.includes("@fontsource/ibm-plex-sans/latin-400.css")],
  ["the Aurora canvas utility is removed", !source.includes("aurora-field")],
  ["desktop navigation remains icon-only", !navigation.includes("min-[1440px]:w-56")],
  ["Orbital Ops terminology replaces Aurora in production source", !/aurora/i.test(source)],
  ["legacy violet palette tokens are removed", !/7c6cff|a59bff|44d7ff/i.test(`${globalCss}\n${source}`)],
  ["the Flight Director command strip is 56px", appHeader.includes("h-14") && appHeader.includes("Flight Director command strip")],
  ["the desktop systems column is 288px", appShell.includes("w-[288px]")],
  ["the systems column starts at 1180px", appShell.includes("min-width: 1180px")],
  ["the conversation exposes an operational feed", messageThread.includes('aria-label="Operational flight feed"')],
  ["long model identifiers are allowed to wrap", modelCard.includes("[overflow-wrap:anywhere]") && !modelCard.includes("truncate")],
  ["the local font set excludes Manrope", !appEntry.includes("@fontsource/manrope")],
  ["tertiary text meets AA contrast on raised panels", globalCss.includes("--subtle: #8494a4")],
  ["the page does not suppress horizontal overflow globally", !/body\s*\{[^}]*overflow-x:\s*hidden/s.test(globalCss)],
  ["icon rail labels are visible on hover and focus", globalCss.includes(".group[data-tooltip]:hover::after") && globalCss.includes(".group[data-tooltip]:focus-visible::after")],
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
