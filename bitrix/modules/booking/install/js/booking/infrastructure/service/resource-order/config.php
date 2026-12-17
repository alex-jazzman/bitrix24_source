<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/resource-order.bundle.js',
	'css' => './dist/resource-order.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.lib.api-client',
	],
	'skip_core' => true,
];
