<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/reselect-file.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.feature.file-handle-resume',
		'disk.docked-uploader.internal.feature.upload-transport',
		'disk.docked-uploader.internal.model',
		'main.core',
		'ui.notification',
	],
	'skip_core' => false,
];
