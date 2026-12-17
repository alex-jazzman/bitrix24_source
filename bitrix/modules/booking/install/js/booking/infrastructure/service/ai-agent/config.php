<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/ai-agent.bundle.js',
	'css' => './dist/ai-agent.bundle.css',
	'rel' => [
		'main.polyfill.core',
		'booking.lib.api-client',
	],
	'skip_core' => true,
];
