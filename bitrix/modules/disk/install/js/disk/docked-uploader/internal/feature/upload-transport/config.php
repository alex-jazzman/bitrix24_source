<?php

use Bitrix\Disk\Config\Feature\DockedUploaderUnlimitedFileSizeFlag;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Loader;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/upload-transport.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.const.ownership',
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.const.transport',
		'disk.docked-uploader.internal.feature.a11y-announcer',
		'disk.docked-uploader.internal.feature.bizproc-gate',
		'disk.docked-uploader.internal.feature.bizproc-params',
		'disk.docked-uploader.internal.feature.file-handle-resume',
		'disk.docked-uploader.internal.feature.grid-refresh',
		'disk.docked-uploader.internal.feature.ownership',
		'disk.docked-uploader.internal.infrastructure.service.queue-service',
		'disk.docked-uploader.internal.lib.chunk',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.notification',
	],
	'skip_core' => false,
	'settings' => [
		'unlimitedFileSize' => Loader::includeModule('disk')
			&& Feature::isEnabled(DockedUploaderUnlimitedFileSizeFlag::class),
	],
];
