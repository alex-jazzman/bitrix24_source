<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/message-status.bundle.js',
	'css' => './dist/message-status.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.lib.api-client',
	],
	'skip_core' => true,
];
