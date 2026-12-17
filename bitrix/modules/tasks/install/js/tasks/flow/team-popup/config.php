<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/team-popup.bundle.css',
	'js' => 'dist/team-popup.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.loader',
		'main.popup',
		'main.sidepanel',
		'tasks.side-panel-integration',
		'ui.a11y',
		'ui.buttons',
	],
	'skip_core' => false,
];
