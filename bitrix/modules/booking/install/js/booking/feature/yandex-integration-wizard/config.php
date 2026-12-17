<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/yandex-integration-wizard.bundle.js',
	'css' => './dist/yandex-integration-wizard.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.infrastructure.service.yandex-integration',
		'booking.lib.store',
	],
	'skip_core' => true,
];
