<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/bizproc-gate.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.feature.bizproc-params',
		'disk.docked-uploader.internal.infrastructure.service.bizproc-service',
		'disk.docked-uploader.internal.model',
	],
	'skip_core' => true,
];
