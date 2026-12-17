<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/menu.bundle.css',
	'js' => 'dist/menu.bundle.js',
	'namespace' => 'BX.UI.System',
	'rel' => [
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.buttons',
		'ui.cnt',
		'ui.icon-set.api.core',
		'ui.icon-set.main',
		'ui.icon-set.outline',
	],
	'skip_core' => false,
];
