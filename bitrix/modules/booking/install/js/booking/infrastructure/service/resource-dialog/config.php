<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/resource-dialog.bundle.js',
	'css' => './dist/resource-dialog.bundle.css',
	'rel' => [
		'booking.infrastructure.service.booking',
		'booking.infrastructure.service.crm-client',
		'booking.infrastructure.service.resource',
		'booking.lib.api-client',
		'booking.lib.request-cache',
		'main.core',
	],
	'skip_core' => false,
];
