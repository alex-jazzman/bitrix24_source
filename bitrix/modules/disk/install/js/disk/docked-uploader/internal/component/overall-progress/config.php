<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/overall-progress.bundle.js',
	'css' => './dist/overall-progress.bundle.css',
	'rel' => [
		'disk.docked-uploader.internal.lib.format-size',
		'disk.docked-uploader.internal.lib.progress',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
