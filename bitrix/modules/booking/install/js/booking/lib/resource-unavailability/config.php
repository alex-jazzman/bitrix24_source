<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/resource-unavailability.bundle.js',
	'css' => './dist/resource-unavailability.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.lib.timezone',
		'main.date',
	],
	'skip_core' => true,
];
