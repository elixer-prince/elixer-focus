import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";

const shellStyles = readFileSync(
  resolve(process.cwd(), "src/app/index.css"),
  "utf8",
);
const sidebarComponent = readFileSync(
  resolve(
    process.cwd(),
    "src/features/ui/navigation/Sidebar/Default/components/Index.tsx",
  ),
  "utf8",
);
const musicPlayerComponent = readFileSync(
  resolve(process.cwd(), "src/features/music-player/components/Index.tsx"),
  "utf8",
);
const navbarComponent = readFileSync(
  resolve(
    process.cwd(),
    "src/features/ui/navigation/Navbar/components/Index.tsx",
  ),
  "utf8",
);
const defaultLayout = readFileSync(
  resolve(process.cwd(), "src/app/layout/Default.tsx"),
  "utf8",
);
const settingsLayout = readFileSync(
  resolve(process.cwd(), "src/app/layout/Settings.tsx"),
  "utf8",
);

describe("default sidebar dimensions", () => {
  it("uses the measured desktop width and padding", () => {
    expect(shellStyles).toMatch(/--sidebar-width:\s*280px;/);
    expect(shellStyles).toMatch(
      /--default-sidebar-width:\s*var\(--sidebar-collapsed-width\);/,
    );
    expect(shellStyles).toMatch(/--sidebar-inset-inline:\s*16px;/);
    expect(shellStyles).toMatch(/--sidebar-inset-block-start:\s*16px;/);
    expect(shellStyles).toMatch(/--sidebar-inset-block-end:\s*16px;/);
  });

  it("keeps navigation links compact", () => {
    expect(shellStyles).toMatch(/--sidebar-link-stack-gap:\s*0\.25rem;/);
    expect(shellStyles).toMatch(/--sidebar-brand-link-gap:\s*0\.125rem;/);
    expect(shellStyles).toMatch(/--sidebar-link-icon-gap:\s*0\.375rem;/);
    expect(shellStyles).toMatch(/--sidebar-link-padding-block:\s*0\.375rem;/);
    expect(shellStyles).toMatch(/--sidebar-link-padding-inline:\s*0\.5rem;/);
    expect(shellStyles).toMatch(/--sidebar-icon-size:\s*1\.375rem;/);
  });

  it("keeps the rail and content offsets fixed while the sidebar expands", () => {
    expect(shellStyles).toMatch(/--sidebar-collapsed-width:\s*72px;/);
    expect(shellStyles).toMatch(
      /--default-sidebar-width:\s*var\(--sidebar-collapsed-width\);/,
    );
    expect(sidebarComponent).toMatch(
      /data-\[expanded=true\]:w-\(--sidebar-width\)/,
    );
    expect(navbarComponent).toMatch(/md:left-\(--default-sidebar-width\)/);
    expect(defaultLayout).toMatch(/md:ml-\(--default-sidebar-width\)/);
    expect(shellStyles).toMatch(
      /\.music-player\[data-placement="sidebar"\]\[data-player-expanded="false"\][\s\S]*?\.music-player-details\s*\{\s*display:\s*none;/,
    );
    expect(shellStyles).toMatch(
      /@variant md\s*\{[\s\S]*?\.music-player\[data-placement="sidebar"\]\s*\{\s*pointer-events:\s*auto;\s*z-index:\s*40;/,
    );
    expect(shellStyles).not.toMatch(/\.app-shell\[data-sidebar-expanded=/);
  });

  it("keeps the settings sidebar at the expanded width", () => {
    expect(shellStyles).toMatch(/--sidebar-width:\s*280px;/);
    expect(settingsLayout).toMatch(/sm:ml-\(--sidebar-width\)/);
  });

  it("keeps the docked player interactive above the full height sidebar", () => {
    expect(sidebarComponent).toMatch(/className="[^"]*\bz-40\b/);
    expect(musicPlayerComponent).toMatch(/className=\{[\s\S]*?\bz-30\b/);
    expect(shellStyles).toMatch(
      /@variant md\s*\{[\s\S]*?\.music-player\[data-placement="sidebar"\]\s*\{\s*pointer-events:\s*auto;\s*z-index:\s*40;/,
    );
  });

  it("anchors the music player to the viewport bottom", () => {
    expect(musicPlayerComponent).toMatch(/className=\{[\s\S]*?\bfixed\b/);
    expect(musicPlayerComponent).toMatch(
      /bottom-\(--music-player-floating-bottom-inset\)/,
    );
  });

  it("keeps collapsed link labels available to assistive technology", () => {
    expect(sidebarComponent).toMatch(
      /group-data-\[expanded=false\]\/sidebar:max-w-0/,
    );
    expect(sidebarComponent).toMatch(
      /group-data-\[expanded=false\]\/sidebar:-translate-x-2/,
    );
    expect(sidebarComponent).toMatch(/className="[^"]*\bfixed\b/);
  });

  it("anchors the sidebar to the viewport top and bottom", () => {
    expect(sidebarComponent).toMatch(
      /className="[^"]*\bfixed\b[^\"]*top-\(--shell-viewport-edge-inset\)[^\"]*bottom-\(--shell-viewport-edge-inset\)[^\"]*left-\(--shell-viewport-edge-inset\)/,
    );
  });

  it("softens the background behind the main sidebar", () => {
    expect(sidebarComponent).toMatch(
      /className="[^\"]*\bbg-base-100\/80\b[^\"]*\bbackdrop-blur-md\b/,
    );
  });

  it("keeps component styling in Tailwind utilities instead of BEM selectors", () => {
    expect(shellStyles).not.toMatch(/\.[\w-]+__[\w-]+/);
    expect(sidebarComponent).not.toMatch(/default-sidebar__/);
    expect(musicPlayerComponent).not.toMatch(/music-player__/);
  });
});
