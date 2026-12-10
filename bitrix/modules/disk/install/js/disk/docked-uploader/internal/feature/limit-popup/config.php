<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/limit-popup.bundle.js',
	'rel' => [
		'disk.docked-uploader.internal.feature.analytics',
		'disk.docked-uploader.internal.lib.z-index',
		'disk.docked-uploader.internal.model',
		'main.core',
		'main.core.events',
		'ui.info-helper',
	],
	'skip_core' => false,
];
