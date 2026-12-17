<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/resource-type.bundle.js',
	'css' => './dist/resource-type.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.infrastructure.service.resource-type',
		'booking.lib.store',
	],
	'skip_core' => true,
];
