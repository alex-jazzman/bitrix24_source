<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/counters.bundle.js',
	'css' => './dist/counters.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.feature.booking',
		'booking.feature.calendar',
		'booking.infrastructure.service.counters',
		'booking.lib.store',
	],
	'skip_core' => true,
];
