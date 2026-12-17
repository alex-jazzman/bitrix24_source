<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/viewer.bundle.js',
	'css' => './dist/viewer.bundle.css',
	'namespace' => 'BX.UI.Viewer',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.loader',
		'main.popup',
		'ui.a11y',
		'ui.buttons',
		'ui.design-tokens',
		'ui.fonts.opensans',
		'ui.icon-set.actions',
		'ui.icon-set.api.core',
		'ui.icon-set.main',
		'ui.icon-set.outline',
		'ui.icons.generator',
	],
	'skip_core' => false,
];
