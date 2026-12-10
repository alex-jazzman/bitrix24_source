<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/index.bundle.css',
	'js' => 'dist/index.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.form-elements.field',
		'ui.form-elements.view',
		'ui.section',
	],
	'skip_core' => false,
];