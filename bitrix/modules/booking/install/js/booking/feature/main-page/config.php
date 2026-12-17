<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/main-page.bundle.js',
	'css' => './dist/main-page.bundle.css',
	'rel' => [
		'booking.const',
		'booking.infrastructure.service.ai-call-banner',
		'booking.infrastructure.service.main-page',
		'booking.lib.date-period',
		'booking.lib.resources-date-cache',
		'booking.lib.store',
		'main.core',
	],
	'skip_core' => false,
];
