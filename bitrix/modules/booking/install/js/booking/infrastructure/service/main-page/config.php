<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/main-page.bundle.js',
	'css' => './dist/main-page.bundle.css',
	'rel' => [
		'booking.const',
		'booking.infrastructure.service.booking',
		'booking.infrastructure.service.crm-client',
		'booking.infrastructure.service.resource',
		'booking.infrastructure.service.resource-type',
		'booking.infrastructure.service.wait-list-item',
		'booking.lib.api-client',
		'main.core',
		'main.core.cache',
	],
	'skip_core' => false,
];
