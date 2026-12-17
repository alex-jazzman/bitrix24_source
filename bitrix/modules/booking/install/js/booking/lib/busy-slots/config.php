<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/busy-slots.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.feature.resource-dialog',
		'booking.lib.cell',
		'booking.lib.duration',
		'booking.lib.resource-unavailability',
		'booking.lib.resources-date-cache',
		'booking.lib.slot-ranges',
		'booking.lib.store',
	],
	'skip_core' => true,
];
