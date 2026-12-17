<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/option.bundle.js',
	'css' => './dist/option.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.infrastructure.service.option',
	],
	'skip_core' => true,
];
