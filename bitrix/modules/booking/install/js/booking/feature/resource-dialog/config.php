<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/resource-dialog.bundle.js',
	'css' => './dist/resource-dialog.bundle.css',
	'rel' => [
		'booking.const',
		'booking.infrastructure.service.resource-dialog',
		'booking.lib.resources-date-cache',
		'booking.lib.store',
		'main.core',
	],
	'skip_core' => false,
];
