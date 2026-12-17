<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/crm-form-settings.bundle.js',
	'css' => './dist/crm-form-settings.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.infrastructure.service.resource-sku-relations',
		'booking.lib.api-client',
	],
	'skip_core' => true,
];
