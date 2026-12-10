<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/bizproc-drawer.bundle.js',
	'css' => './dist/bizproc-drawer.bundle.css',
	'rel' => [
		'disk.docked-uploader.internal.lib.load-timeout',
		'disk.docked-uploader.internal.lib.z-index',
		'main.core',
		'ui.buttons',
		'ui.system.typography',
	],
	'skip_core' => false,
];
