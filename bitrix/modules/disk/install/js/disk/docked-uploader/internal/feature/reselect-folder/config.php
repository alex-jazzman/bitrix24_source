<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/reselect-folder.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.const.status',
		'disk.docked-uploader.internal.feature.a11y-announcer',
		'disk.docked-uploader.internal.feature.file-handle-resume',
		'disk.docked-uploader.internal.feature.ownership',
		'disk.docked-uploader.internal.feature.upload-transport',
		'disk.docked-uploader.internal.lib.directory-walk',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.notification',
	],
	'skip_core' => false,
];
