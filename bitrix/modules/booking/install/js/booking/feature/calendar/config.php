<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/calendar.bundle.js',
	'css' => './dist/calendar.bundle.css',
	'rel' => [
		'booking.const',
		'booking.infrastructure.service.calendar',
		'booking.lib.booking-filter',
		'booking.lib.store',
		'main.core',
	],
	'skip_core' => false,
];
