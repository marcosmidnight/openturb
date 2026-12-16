import fs from "node:fs";
import { defineConfig, type Plugin, type UserConfig } from "vite";

// One config, three builds:
//   vite                      dev server for the site + playground
//   vite build                site → site-dist/ (GitHub Pages)
//   vite build --mode lib     npm ES module → dist/openturb.js
//   vite build --mode embed   CDN script → dist/openturb.min.js

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const banner = `/*! OpenTurb v${pkg.version} | MIT License | https://github.com/marcos-midnight/openturb */`;
const define = { __OPENTURB_VERSION__: JSON.stringify(pkg.version) };
const target = ["chrome90", "firefox90", "safari14", "edge90"];

/** Prepend the license banner after minification (which strips comments). */
const bannerPlugin: Plugin = {
  name: "openturb-banner",
  enforce: "post",
  generateBundle(_, bundle) {
    for (const [name, chunk] of Object.entries(bundle)) {
      if (chunk.type !== "chunk") continue;
      chunk.code = banner + "\n" + chunk.code;
      // Shift the source map down by the banner line.
      const map = bundle[name + ".map"];
      if (map?.type === "asset" && typeof map.source === "string") {
        const json = JSON.parse(map.source);
        json.mappings = ";" + json.mappings;
        map.source = JSON.stringify(json);
      }
    }
  },
};

// Dev server fixes for the demo media and the static metrics page:
// - Vite labels .ts files as TypeScript (text/javascript); Safari's native HLS
//   refuses MPEG-TS segments served with that type.
// - /metrics/ must serve public/metrics/index.html, not the SPA fallback.
const demoServing: Plugin = {
  name: "openturb-demo-serving",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = (req.url || "").split("?")[0];
      if (/^\/metrics\/?$/.test(path)) req.url = "/metrics/index.html";
      else if (path.endsWith(".ts") && path.startsWith("/media/")) {
        const file = new URL("./site/public" + decodeURIComponent(path), import.meta.url);
        if (!path.includes("..") && fs.existsSync(file)) {
          res.writeHead(200, { "Content-Type": "video/mp2t", "Content-Length": fs.statSync(file).size });
          return void fs.createReadStream(file).pipe(res);
        }
      }
      else if (path.endsWith(".m3u8")) res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
      next();
    });
  },
};

const library = (config: NonNullable<UserConfig["build"]>): UserConfig => ({
  define,
  // ASCII output: strings survive servers that omit "charset=utf-8".
  esbuild: { charset: "ascii" },
  plugins: [bannerPlugin],
  build: { outDir: "dist", target, sourcemap: true, ...config },
});

export default defineConfig(({ mode }) => {
  // npm build: ES module, hls.js loaded lazily as a separate chunk only for HLS sources.
  if (mode === "lib")
    return library({
      emptyOutDir: true,
      lib: { entry: "src/index.ts", formats: ["es"], fileName: () => "openturb.js" },
      rollupOptions: { external: [/^hls\.js/] },
    });

  // CDN build: one self-contained classic script that auto-mounts players.
  if (mode === "embed")
    return library({
      emptyOutDir: false,
      lib: { entry: "src/embed.ts", formats: ["iife"], name: "OpenTurbEmbed", fileName: () => "openturb.min.js" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    });

  // Landing page + playground, deployed to GitHub Pages. Relative base works on
  // both https://<user>.github.io/openturb/ and a custom domain.
  return {
    root: "site",
    base: "./",
    define,
    plugins: [demoServing],
    build: { outDir: "../site-dist", emptyOutDir: true, target: "es2021" },
  };
});
