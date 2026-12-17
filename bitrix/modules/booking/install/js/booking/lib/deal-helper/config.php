<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/deal-helper.bundle.js',
	'rel' => [
		'booking.const',
		'booking.feature.booking',
		'booking.feature.deal-category',
		'booking.feature.main-page',
		'booking.feature.wait-list',
		'booking.lib.store',
		'main.core',
		'main.popup',
		'main.sidepanel',
	],
	'skip_core' => false,
];
