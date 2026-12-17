<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/booking.bundle.js',
	'css' => './dist/booking.bundle.css',
	'rel' => [
		'booking.const',
		'booking.feature.main-page',
		'booking.feature.resources',
		'booking.infrastructure.service.booking',
		'booking.infrastructure.service.message',
		'booking.lib.booking-filter',
		'booking.lib.date-period',
		'booking.lib.deep-to-raw',
		'booking.lib.request-revision-guard',
		'booking.lib.resource-unavailability',
		'booking.lib.store',
		'main.core',
	],
	'skip_core' => false,
];
