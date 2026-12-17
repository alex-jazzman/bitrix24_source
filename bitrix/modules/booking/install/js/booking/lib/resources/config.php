<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/resources.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.feature.favorites',
		'booking.feature.main-page',
		'booking.lib.store',
	],
	'skip_core' => true,
];
