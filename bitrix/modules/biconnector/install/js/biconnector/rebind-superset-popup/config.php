<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/rebind-superset-popup.bundle.js',
	'rel' => [
		'biconnector.card-select-popup',
		'biconnector.error-message',
		'main.core',
		'ui.buttons',
		'ui.notification',
		'ui.system.dialog',
	],
	'skip_core' => false,
];
