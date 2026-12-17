<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/request-cache.bundle.js',
	'css' => './dist/request-cache.bundle.css',
	'rel' => [
		'main.polyfill.core',
	],
	'skip_core' => true,
];
