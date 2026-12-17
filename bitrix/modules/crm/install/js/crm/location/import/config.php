<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/import.bundle.js',
    'css' => './dist/import.bundle.css',
    'rel' => [
		'main.core',
		'main.popup',
		'main.sidepanel',
		'ui.a11y',
		'ui.buttons',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.progressbar',
		'ui.system.alert',
		'ui.system.checkbox',
		'ui.system.dialog',
		'ui.system.input.vue',
		'ui.system.menu.vue',
		'ui.system.typography.vue',
		'ui.uploader.tile-widget',
		'ui.uploader.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
