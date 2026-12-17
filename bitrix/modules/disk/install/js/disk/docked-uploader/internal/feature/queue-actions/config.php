<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/queue-actions.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.const.transport',
		'disk.docked-uploader.internal.feature.a11y-announcer',
		'disk.docked-uploader.internal.feature.analytics',
		'disk.docked-uploader.internal.feature.bizproc-gate',
		'disk.docked-uploader.internal.feature.bizproc-params',
		'disk.docked-uploader.internal.feature.file-handle-resume',
		'disk.docked-uploader.internal.feature.mount-singleton',
		'disk.docked-uploader.internal.feature.ownership',
		'disk.docked-uploader.internal.feature.pick-files',
		'disk.docked-uploader.internal.feature.upload-transport',
		'disk.docked-uploader.internal.infrastructure.service.queue-service',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.notification',
	],
	'skip_core' => false,
];
