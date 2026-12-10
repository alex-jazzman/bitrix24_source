<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/bizproc-params.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.infrastructure.service.bizproc-params-store',
		'disk.docked-uploader.internal.infrastructure.service.bizproc-service',
		'disk.docked-uploader.internal.lib.broadcast',
		'disk.docked-uploader.internal.lib.tab-id',
		'disk.docked-uploader.internal.model',
		'main.core',
	],
	'skip_core' => false,
];
