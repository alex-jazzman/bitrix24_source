<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/deal-category.bundle.js',
	'css' => './dist/deal-category.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.infrastructure.service.deal-category',
	],
	'skip_core' => true,
];
