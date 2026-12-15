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
const drawer = readFileSync(join(sourceRoot, "components/layout/WorkspaceDrawer.tsx"), "utf8");
const chart = readFileSync(join(sourceRoot, "components/intelligence/ActivityChart.tsx"), "utf8");
const app = readFileSync(join(sourceRoot, "App.tsx"), "utf8");
const indexHtml = readFileSync(join(projectRoot, "index.html"), "utf8");
const globalCss = readFileSync(join(sourceRoot, "styles/globals.css"), "utf8");
const appEntry = readFileSync(join(sourceRoot, "main.tsx"), "utf8");
const appHeader = readFileSync(join(sourceRoot, "components/layout/AppHeader.tsx"), "utf8");
const messageThread = readFileSync(join(sourceRoot, "components/conversation/MessageThread.tsx"), "utf8");
const composer = readFileSync(join(sourceRoot, "components/conversation/Composer.tsx"), "utf8");
const modelCard = readFileSync(join(sourceRoot, "components/intelligence/ModelCard.tsx"), "utf8");

const checks = [
  ["skip link precedes the application shell", appShell.includes("Skip to main content")],
  ["main landmark is focusable", /<main[\s\S]*?id="main-content"[\s\S]*?tabIndex=\{-1\}/.test(appShell)],
  ["workspace navigation exposes the current destination", drawer.includes('aria-current={active ? "page" : undefined}')],
  ["icon buttons require an accessible label", iconButton.includes("aria-label={label}")],
  ["workspace drawer uses native modal semantics", drawer.includes("<dialog") && drawer.includes("showModal()")],
  ["the workspace drawer opens from the left", drawer.includes('data-side="left"') && drawer.includes("left-0") && !drawer.includes("right-0")],
  ["the workspace trigger exposes drawer state", appHeader.includes('aria-expanded={workspaceOpen}') && appHeader.includes('aria-controls="workspace-drawer"')],
  ["charts provide text alternatives", chart.includes('role="img"') && chart.includes("aria-label={summary}")],
  ["reduced motion is respected", source.includes("prefers-reduced-motion") && source.includes('reducedMotion="user"')],
  ["offscreen metrics reserve intrinsic space", source.includes("content-visibility") && source.includes("contain-intrinsic-size")],
  ["intelligence is loaded lazily", app.includes("lazy(") && app.includes('import("@/components/intelligence")')],
  ["Lucide provides interface icons", source.includes("from \"lucide-react\"")],
  ["no emoji icons are present", !/[\u{1F300}-\u{1FAFF}]/u.test(source)],
  ["runtime requests use relative api routes", !/(fetch\s*\(\s*["'`]https?:\/\/|\baxios\b|XMLHttpRequest)/i.test(source)],
  ["no raster image elements are used", !/<img\b/i.test(source)],
  ["the HTML shell has no remote asset dependency", !/https?:\/\//i.test(indexHtml)],
  ["the focused violet is the primary token", globalCss.includes("--primary: #7c5cfc")],
  ["the focused canvas uses neutral surfaces", globalCss.includes("--background: #09090b") && globalCss.includes("--surface: #141416")],
  ["panels remain opaque", !globalCss.includes("backdrop-filter: blur(18px)")],
  ["fonts are self-hosted", appEntry.includes("@fontsource/ibm-plex-sans/latin-400.css") && appEntry.includes("@fontsource/ibm-plex-mono/latin-400.css")],
  ["the obsolete Aurora canvas utility is removed", !source.includes("aurora-field")],
  ["obsolete flight-console terminology is removed", !/flight director|orbital ops/i.test(source)],
  ["persistent navigation rails are removed", !source.includes("Primary navigation") && !source.includes("Mobile navigation")],
  ["the header is a compact 64px bar", appHeader.includes("h-16") && appHeader.includes('aria-label="RUA"')],
  ["the shell uses one main canvas", !appShell.includes("w-[288px]") && !appShell.includes("<aside")],
  ["the conversation exposes a simple feed", messageThread.includes('aria-label="Conversation"')],
  ["the composer removes the native textarea edge", composer.includes("border-0") && composer.includes("appearance-none") && composer.includes("composer-field")],
  ["the composer grows with its content", composer.includes("field-sizing-content") && composer.includes("resize-y")],
  ["long model identifiers are allowed to wrap", modelCard.includes("[overflow-wrap:anywhere]") && !modelCard.includes("truncate")],
  ["the local font set excludes Manrope", !appEntry.includes("@fontsource/manrope")],
  ["tertiary text meets AA contrast on raised panels", globalCss.includes("--subtle: #8b8b95")],
  ["the page does not suppress horizontal overflow globally", !/body\s*\{[^}]*overflow-x:\s*hidden/s.test(globalCss)],
  ["the empty-state bloom is one-time only", globalCss.includes("animation: signal-bloom 1.8s ease-out 1 both")],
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
