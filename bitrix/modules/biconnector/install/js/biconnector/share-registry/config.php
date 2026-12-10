<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/share-registry.bundle.css',
	'js' => 'dist/share-registry.bundle.js',
	'rel' => [
		'biconnector.apache-superset-dashboard-manager',
		'biconnector.dialog-a11y',
		'biconnector.error-message',
		'biconnector.focus-keeper',
		'main.core',
		'main.core.events',
		'main.sidepanel',
		'ui.a11y',
		'ui.buttons',
		'ui.hint',
		'ui.notification',
		'ui.system.dialog',
	],
	'skip_core' => false,
];
