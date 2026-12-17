<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/sale-channels.bundle.js',
	'css' => './dist/sale-channels.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.infrastructure.service.main-page',
		'booking.lib.store',
	],
	'skip_core' => true,
];
