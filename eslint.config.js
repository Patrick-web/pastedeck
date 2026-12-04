import js from "@eslint/js";
import pluginVue from "eslint-plugin-vue";
import globals from "globals";

export default [
	{
		ignores: ["dist/**", ".wrangler/**", "server/**", "node_modules/**"],
	},
	js.configs.recommended,
	...pluginVue.configs["flat/essential"],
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
];
