import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// https://vite.dev/config/
export default defineConfig({
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	plugins: [vue()],
	server: {
		host: true,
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
					include: ["worker/**/*.test.ts", "shared/**/*.test.ts"],
				},
			},
		],
	},
});
