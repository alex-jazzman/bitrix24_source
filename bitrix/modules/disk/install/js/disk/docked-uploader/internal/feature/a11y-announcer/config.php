<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/a11y-announcer.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.vue3',
	],
	'skip_core' => false,
];
