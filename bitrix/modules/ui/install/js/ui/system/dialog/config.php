<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/dialog.bundle.css',
	'js' => 'dist/dialog.bundle.js',
	'namespace' => 'BX.UI.System',
	'rel' => [
		'main.core',
		'main.popup',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.system.typography',
	],
	'skip_core' => false,
];
