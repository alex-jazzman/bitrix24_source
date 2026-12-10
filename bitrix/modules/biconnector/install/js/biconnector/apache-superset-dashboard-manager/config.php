<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/apache-superset-dashboard-manager.bundle.css',
	'js' => 'dist/apache-superset-dashboard-manager.bundle.js',
	'rel' => [
		'biconnector.dashboard-export-master',
		'biconnector.dashboard-group',
		'biconnector.dashboard-related-items-list',
		'biconnector.dialog-a11y',
		'biconnector.error-message',
		'main.core',
		'main.core.events',
		'sidepanel',
		'ui.a11y',
		'ui.buttons',
		'ui.notification',
		'ui.system.dialog',
	],
	'skip_core' => false,
];
