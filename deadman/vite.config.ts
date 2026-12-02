/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Relative base so the built site works at a GitHub Pages project subpath
// (https://user.github.io/repo/) and at the domain root, with no rebuild.
export default defineConfig({
  base: "./",
  build: {
    target: "safari14",
  },
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png", "fonts/Rye-OFL.txt"],
      manifest: {
        name: "Dead Man's Draw",
        short_name: "Dead Man's Draw",
        description: "Piapot Saloon. A Six-Shooter dice duel on a walnut pegboard.",
        theme_color: "#3a2212",
        background_color: "#140e0a",
        display: "standalone",
        orientation: "any",
        start_url: "./",
        scope: "./",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,woff,woff2,png,ico,txt,webmanifest}"],
        navigateFallback: "index.html",
      },
    }),
  ],
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 20000,
  },
});
