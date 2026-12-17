<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/catalog-service-sku.bundle.js',
	'css' => './dist/catalog-service-sku.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.infrastructure.service.catalog-service-sku',
	],
	'skip_core' => true,
];
