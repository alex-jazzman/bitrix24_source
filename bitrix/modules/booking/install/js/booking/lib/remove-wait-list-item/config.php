<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/remove-wait-list-item.bundle.css',
	'js' => 'dist/remove-wait-list-item.bundle.js',
	'rel' => [
		'booking.const',
		'booking.feature.wait-list',
		'booking.lib.store',
		'main.core',
		'ui.notification',
	],
	'skip_core' => false,
];
