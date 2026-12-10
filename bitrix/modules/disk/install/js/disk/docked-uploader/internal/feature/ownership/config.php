<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/ownership.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.const.ownership',
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.infrastructure.service.queue-service',
		'disk.docked-uploader.internal.lib.broadcast',
		'disk.docked-uploader.internal.lib.chunk',
		'disk.docked-uploader.internal.lib.tab-id',
		'disk.docked-uploader.internal.model',
		'main.core',
	],
	'skip_core' => false,
];
