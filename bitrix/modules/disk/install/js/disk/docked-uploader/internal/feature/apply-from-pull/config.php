<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/apply-from-pull.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.feature.analytics',
		'disk.docked-uploader.internal.feature.grid-refresh',
		'disk.docked-uploader.internal.feature.mount-singleton',
		'disk.docked-uploader.internal.infrastructure.service.queue-service',
		'disk.docked-uploader.internal.model',
		'main.core',
	],
	'skip_core' => false,
];
