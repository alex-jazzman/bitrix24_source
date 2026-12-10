<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/collapsed-bar.bundle.js',
	'css' => './dist/collapsed-bar.bundle.css',
	'rel' => [
		'disk.docked-uploader.internal.component.overall-progress',
		'disk.docked-uploader.internal.lib.aria-label',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
