<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/ai-agent-launcher.bundle.js',
	'css' => './dist/ai-agent-launcher.bundle.css',
	'rel' => [
		'booking.infrastructure.service.ai-agent',
		'main.core',
	],
	'skip_core' => false,
];
