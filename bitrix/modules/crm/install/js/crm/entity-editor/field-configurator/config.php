<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/field-configurator.bundle.js',
	'rel' => [
		'main.core',
		'ui.entity-editor',
	],
	'skip_core' => false,
];
