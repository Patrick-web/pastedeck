import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { pagesRedirect } from "./scripts/pagesRedirect";

// https://vite.dev/config/
export default defineConfig({
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	plugins: [
		vue(),
		// Only on the old Cloudflare Pages site: redirect it to the Worker.
		pagesRedirect("https://pastedeck.justpatrick.workers.dev"),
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
