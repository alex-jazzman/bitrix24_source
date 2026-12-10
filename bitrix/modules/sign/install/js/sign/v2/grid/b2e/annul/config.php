<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/index.bundle.js',
	'rel' => [
		'main.core',
		'sign.v2.grid.b2e.base',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.notification',
	],
	'skip_core' => false,
];
