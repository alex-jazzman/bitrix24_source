<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/folder-conflict.bundle.js',
	'css' => './dist/folder-conflict.bundle.css',
	'rel' => [
		'disk.air-message-box',
		'disk.docked-uploader.internal.const.conflict-policy',
		'disk.docked-uploader.internal.lib.z-index',
		'main.core',
		'ui.buttons',
		'ui.system.dialog',
		'ui.system.typography',
	],
	'skip_core' => false,
];
