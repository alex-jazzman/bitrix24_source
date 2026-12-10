<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}


return [
	'js' => 'dist/base-grid.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'sign.v2.grid.components.action-panel',
	],
	'skip_core' => false,
];
