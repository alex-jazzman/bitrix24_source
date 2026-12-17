<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/resource-creation-wizard.bundle.js',
	'css' => './dist/resource-creation-wizard.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.feature.option',
		'booking.infrastructure.service.resource-wizard',
		'booking.lib.store',
	],
	'skip_core' => true,
];
