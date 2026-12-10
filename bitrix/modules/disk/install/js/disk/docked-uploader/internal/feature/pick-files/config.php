<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/pick-files.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'disk.docked-uploader.internal.const.conflict-policy',
		'disk.docked-uploader.internal.const.transport',
		'disk.docked-uploader.internal.feature.bizproc-gate',
		'disk.docked-uploader.internal.feature.enqueue',
		'disk.docked-uploader.internal.feature.ownership',
		'disk.docked-uploader.internal.feature.upload-transport',
		'disk.docked-uploader.internal.lib.directory-walk',
		'disk.docked-uploader.internal.model',
	],
	'skip_core' => true,
];
