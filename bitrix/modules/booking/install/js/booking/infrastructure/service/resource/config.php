<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/resource.bundle.js',
	'css' => './dist/resource.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.lib.api-client',
		'booking.lib.utils',
	],
	'skip_core' => true,
];
