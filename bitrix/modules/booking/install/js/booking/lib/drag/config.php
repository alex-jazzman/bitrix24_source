<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/drag.bundle.js',
	'rel' => [
		'booking.component.non-draggable-booking-popup',
		'booking.const',
		'booking.feature.booking',
		'booking.feature.wait-list',
		'booking.lib.analytics',
		'booking.lib.busy-slots',
		'booking.lib.deep-to-raw',
		'booking.lib.duration',
		'booking.lib.is-real-id',
		'booking.lib.limit',
		'booking.lib.store',
		'main.core',
		'main.date',
		'main.popup',
		'ui.draganddrop.draggable',
	],
	'skip_core' => false,
];
