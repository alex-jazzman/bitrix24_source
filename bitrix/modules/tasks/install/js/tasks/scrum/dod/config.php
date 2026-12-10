<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/dod.bundle.css',
	'js' => 'dist/dod.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.loader',
		'ui.a11y',
		'ui.buttons',
		'ui.design-tokens.air',
		'ui.dialogs.messagebox',
		'ui.fonts.opensans',
		'ui.layout-form',
		'ui.sidepanel.layout',
	],
	'skip_core' => false,
];
