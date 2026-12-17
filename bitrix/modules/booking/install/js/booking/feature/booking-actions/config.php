<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/booking-actions.bundle.js',
	'css' => './dist/booking-actions.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.infrastructure.service.message',
		'booking.infrastructure.service.message-status',
		'booking.lib.store',
	],
	'skip_core' => true,
];
