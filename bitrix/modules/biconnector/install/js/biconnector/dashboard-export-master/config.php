<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/dashboard-export-master.bundle.css',
	'js' => 'dist/dashboard-export-master.bundle.js',
	'rel' => [
		'biconnector.apache-superset-analytics',
		'biconnector.apache-superset-dashboard-manager',
		'main.core',
		'main.core.events',
		'main.loader',
		'main.popup',
		'ui.a11y',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.entity-selector',
		'ui.forms',
	],
	'skip_core' => false,
];
