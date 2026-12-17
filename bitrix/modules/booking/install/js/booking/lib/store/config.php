<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/store.bundle.js',
	'css' => './dist/store.bundle.css',
	'rel' => [
		'main.polyfill.core',
	],
	'skip_core' => true,
];
