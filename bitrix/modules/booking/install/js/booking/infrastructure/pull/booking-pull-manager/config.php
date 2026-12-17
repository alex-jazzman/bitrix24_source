<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/booking-pull-manager.bundle.js',
	'rel' => [
		'booking.const',
		'booking.feature.booking',
		'booking.feature.counters',
		'booking.feature.main-page',
		'booking.feature.resource-type',
		'booking.feature.resources',
		'booking.feature.wait-list',
		'main.core',
		'pull.queuemanager',
	],
	'skip_core' => false,
];
