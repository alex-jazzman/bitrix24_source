<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/sidepanel.menu.bundle.css',
	'js' => 'dist/sidepanel.menu.bundle.js',
	'namespace' => 'BX.UI.SidePanel',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.fonts.opensans',
	],
	'skip_core' => false,
];
