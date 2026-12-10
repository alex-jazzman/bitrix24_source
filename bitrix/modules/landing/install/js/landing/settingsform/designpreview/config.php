<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/designpreview.bundle.css',
	'js' => 'dist/designpreview.bundle.js',
	'namespace' => 'BX.Landing.SettingsForm',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.design-tokens',
	],
	'skip_core' => false,
];