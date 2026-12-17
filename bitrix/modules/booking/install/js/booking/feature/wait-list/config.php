<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/wait-list.bundle.js',
	'css' => './dist/wait-list.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.feature.main-page',
		'booking.infrastructure.service.wait-list-item',
		'booking.lib.store',
	],
	'skip_core' => true,
];
