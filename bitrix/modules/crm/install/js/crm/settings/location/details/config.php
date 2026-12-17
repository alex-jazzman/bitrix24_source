<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/details.bundle.js',
    'css' => './dist/details.bundle.css',
    'rel' => [
		'main.core',
		'main.sidepanel',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.alert',
		'ui.system.input.vue',
		'ui.system.menu.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
