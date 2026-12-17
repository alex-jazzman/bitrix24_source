<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/favorites.bundle.js',
	'css' => './dist/favorites.bundle.css',
	'rel' => [
		'booking.const',
		'booking.infrastructure.service.favorites',
		'booking.lib.store',
		'main.core',
	],
	'skip_core' => false,
];
