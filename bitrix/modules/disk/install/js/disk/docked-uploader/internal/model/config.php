<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/model.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.const.action',
		'disk.docked-uploader.internal.const.status',
		'main.core',
		'ui.vue3',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
