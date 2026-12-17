<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/analytics.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.lib.store',
		'ui.analytics',
	],
	'skip_core' => true,
];
