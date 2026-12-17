<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/booking-filter.bundle.js',
	'rel' => [
		'booking.const',
		'booking.lib.store',
		'main.core',
	],
	'skip_core' => false,
];
