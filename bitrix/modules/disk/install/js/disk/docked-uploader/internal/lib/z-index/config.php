<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/z-index.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'main.core.z-index-manager',
	],
	'skip_core' => true,
];
