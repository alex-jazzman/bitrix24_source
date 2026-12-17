<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/skeleton.bundle.css',
	'js' => 'dist/skeleton.bundle.js',
	'namespace' => 'BX.UI.System',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
