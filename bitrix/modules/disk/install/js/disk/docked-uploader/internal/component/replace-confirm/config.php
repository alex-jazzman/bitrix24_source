<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/replace-confirm.bundle.js',
	'css' => './dist/replace-confirm.bundle.css',
	'rel' => [
		'disk.air-message-box',
		'disk.docked-uploader.internal.lib.z-index',
		'main.core',
		'ui.buttons',
		'ui.system.dialog',
		'ui.system.typography',
	],
	'skip_core' => false,
];
