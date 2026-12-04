import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { serviceWorker } from "./scripts/serviceWorker.ts";

// https://vite.dev/config/
export default defineConfig({
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	plugins: [
		vue(),
		// dist/sw.js: the service worker (offline, updates, sharing into the app).
		serviceWorker(),
	],
	server: {
		host: true,
		// Room/event WebSockets and the API go to the Worker (`bun run worker:dev`, port 8787).
		proxy: {
			"/ws": { target: "http://localhost:8787", ws: true },
			"/api": { target: "http://localhost:8787" },
		},
	},
	test: {
		projects: [
			{
				extends: true,
				test: { name: "app", environment: "jsdom", include: ["src/**/*.test.{js,ts}"] },
			},
			{
				test: {
					name: "worker",
					environment: "node",
					include: ["worker/**/*.test.ts", "shared/**/*.test.ts", "scripts/**/*.test.ts"],
				},
			},
		],
	},
});
