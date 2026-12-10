<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/public-tab.bundle.js',
	'css' => 'dist/public-tab.bundle.css',
	'rel' => [
		'clipboard',
		'main.core',
		'note.client',
		'note.ui.notify',
		'note.ui.theme-context',
		'ui.a11y',
		'ui.date-picker',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.switcher',
		'ui.system.input.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
