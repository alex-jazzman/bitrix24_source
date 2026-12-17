<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/rich-text-disk.bundle.js',
	'rel' => [
		'crm.entity-editor',
		'main.core',
		'main.core.events',
		'ui.notification',
	],
	'skip_core' => false,
];
