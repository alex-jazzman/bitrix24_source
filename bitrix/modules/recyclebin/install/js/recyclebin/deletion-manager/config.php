<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/deletion-manager.bundle.css',
	'js' => 'dist/deletion-manager.bundle.js',
	'rel' => [
		'main.core',
		'main.core.cache',
		'main.core.events',
		'ui.design-tokens',
		'ui.progressbar',
	],
	'skip_core' => false,
];
