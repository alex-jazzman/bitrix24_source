<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/yandex-integration.bundle.js',
	'css' => './dist/yandex-integration.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.infrastructure.service.resource',
		'booking.lib.api-client',
		'booking.lib.yandex-cabinet-link',
	],
	'skip_core' => true,
];
