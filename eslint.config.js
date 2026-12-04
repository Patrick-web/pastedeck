import js from "@eslint/js";
import pluginVue from "eslint-plugin-vue";
import {
	configureVueProject,
	defineConfigWithVueTs,
	vueTsConfigs,
} from "@vue/eslint-config-typescript";
import globals from "globals";

// While the JS → TS migration is in progress, .vue files may use either
// <script> or <script lang="ts">.
configureVueProject({ scriptLangs: ["ts", "js"] });

export default defineConfigWithVueTs(
	{
		ignores: ["dist/**", ".wrangler/**", "server/**", "node_modules/**", "worker/worker-configuration.d.ts"],
	},
	js.configs.recommended,
	pluginVue.configs["flat/essential"],
	vueTsConfigs.recommended,
	{
		languageOptions: {
			ecmaVersion: "latest",
			sourceType: "module",
			globals: { ...globals.browser },
		},
		rules: {
			// Single-word names (Settings, Loader) are fine in an app this size.
			"vue/multi-word-component-names": "off",
		},
	},
	{
		files: ["*.config.js"],
		languageOptions: {
			globals: { ...globals.node },
		},
	},
);
