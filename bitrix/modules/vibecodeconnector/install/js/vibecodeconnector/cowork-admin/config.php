<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/cowork-admin.bundle.js',
	'css' => 'dist/cowork-admin.bundle.css',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'vibecodeconnector.ai-quota-analytics',
		'vibecodeconnector.embed',
	],
	'skip_core' => false,
];
