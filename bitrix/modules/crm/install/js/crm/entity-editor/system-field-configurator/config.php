<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/system-field-configurator.bundle.css',
	'js' => 'dist/system-field-configurator.bundle.js',
	'rel' => [
		'crm.entity-selector',
		'main.core',
		'main.core.events',
		'ui.alerts',
		'ui.entity-editor',
		'ui.notification',
	],
	'skip_core' => false,
];
