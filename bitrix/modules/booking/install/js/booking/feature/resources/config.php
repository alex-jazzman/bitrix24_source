<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/resources.bundle.js',
	'css' => './dist/resources.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.infrastructure.service.resource',
		'booking.infrastructure.service.resource-sku-relations',
		'booking.lib.deep-to-raw',
		'booking.lib.store',
	],
	'skip_core' => true,
];
