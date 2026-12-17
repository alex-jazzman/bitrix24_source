<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/deal-category.bundle.js',
	'css' => './dist/deal-category.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.lib.api-client',
		'booking.lib.request-cache',
	],
	'skip_core' => true,
];
