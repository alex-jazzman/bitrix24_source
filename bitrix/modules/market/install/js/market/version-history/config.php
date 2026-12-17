<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/version-history.bundle.js',
	'css' => './dist/version-history.bundle.css',
	'rel' => [
		'main.core',
		'ui.a11y',
		'ui.design-tokens',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.label',
		'ui.system.label.vue',
		'ui.system.typography.vue',
		'ui.vue3',
	],
	'skip_core' => false,
];
