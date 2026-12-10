<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/grid-refresh.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.feature.mount-singleton',
		'disk.docked-uploader.internal.model',
		'main.core',
	],
	'skip_core' => false,
];
