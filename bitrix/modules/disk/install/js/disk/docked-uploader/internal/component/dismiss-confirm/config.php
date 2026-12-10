<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/dismiss-confirm.bundle.js',
	'css' => './dist/dismiss-confirm.bundle.css',
	'rel' => [
		'disk.docked-uploader.internal.lib.z-index',
		'main.core',
		'ui.buttons',
		'ui.system.dialog',
		'ui.system.typography',
	],
	'skip_core' => false,
];
