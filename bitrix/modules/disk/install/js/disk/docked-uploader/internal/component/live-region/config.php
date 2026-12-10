<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/live-region.bundle.js',
	'css' => './dist/live-region.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'disk.docked-uploader.internal.feature.a11y-announcer',
		'ui.vue3',
	],
	'skip_core' => true,
];
