<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/result.bundle.css',
	'js' => 'dist/result.bundle.js',
	'rel' => [
		'bizproc.types',
		'main.core',
		'ui.hint',
		'ui.system.typography',
	],
	'skip_core' => false,
];
