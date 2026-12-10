<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/app.bundle.js',
	'css' => 'dist/app.bundle.css',
	'rel' => [
		'main.core',
		'main.core.events',
		'note.analytics',
		'note.archive',
		'note.client',
		'note.editor',
		'note.recyclebin',
		'note.search-window',
		'note.shared',
		'note.sidebar',
		'note.ui.assets',
		'note.ui.loader',
		'note.ui.mobile-bridge',
		'note.ui.notify',
		'note.ui.rail-geometry',
		'note.ui.theme-context',
		'note.workspace',
		'pull.client',
		'ui.a11y',
		'ui.buttons',
		'ui.design-tokens.air',
		'ui.icon-set.api.vue',
		'ui.icon-set.main',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.system.dialog',
		'ui.system.illustration.vue',
		'ui.system.input',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.router',
	],
	'skip_core' => false,
];
