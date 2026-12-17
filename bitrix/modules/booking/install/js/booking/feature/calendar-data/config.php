<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/calendar-data.bundle.js',
	'css' => './dist/calendar-data.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.infrastructure.service.calendar-data',
		'booking.lib.store',
	],
	'skip_core' => true,
];
