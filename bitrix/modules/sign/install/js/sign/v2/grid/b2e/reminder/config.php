<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}


return [
	'js' => 'dist/reminder.bundle.js',
	'rel' => [
		'main.core',
		'sign.v2.grid.b2e.base',
		'ui.buttons',
		'ui.notification',
		'ui.system.tooltip',
	],
	'skip_core' => false,
];
