<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/crm-client.bundle.js',
	'css' => './dist/crm-client.bundle.css',
	'rel' => [
		'booking.const',
		'booking.lib.api-client',
		'main.core',
	],
	'skip_core' => false,
];
