export default {
	// CSS is produced by `air/hc-tokens-converter.js` from the generated air tokens, not
	// by chef — `protected` keeps this extension out of bulk `chef build` runs, exactly
	// like the sibling `ui.design-tokens.air`.
	// `input` points at the generated stylesheet so `chef aliases` resolves the side-effect
	// import (`import 'ui.design-tokens.air.high-contrast'`) to it; the sibling
	// `dist/high-contrast-tokens.d.css.ts` (allowArbitraryExtensions) prevents TS2882.
	// `output` names that same file on purpose: without it an explicit `chef build` drops a
	// duplicate `bundle.css` into the extension root, and config.php serves `dist/` anyway.
	protected: true,
	input: './dist/high-contrast-tokens.css',
	output: { js: './dist/high-contrast-tokens.bundle.js', css: './dist/high-contrast-tokens.css' },
};
