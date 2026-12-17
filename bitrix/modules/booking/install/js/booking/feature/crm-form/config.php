<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/crm-form.bundle.js',
	'css' => './dist/crm-form.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.const',
		'booking.infrastructure.service.crm-form-settings',
		'booking.infrastructure.service.resource-type',
		'booking.lib.store',
	],
	'skip_core' => true,
];
