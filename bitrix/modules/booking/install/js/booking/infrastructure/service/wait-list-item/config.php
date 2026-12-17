<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/wait-list-item.bundle.js',
	'css' => './dist/wait-list-item.bundle.css',
	'rel' => [
		'booking.infrastructure.service.crm-client',
		'booking.lib.api-client',
		'main.core',
	],
	'skip_core' => false,
];
