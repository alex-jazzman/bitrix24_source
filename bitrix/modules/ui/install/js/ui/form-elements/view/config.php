<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/view.bundle.css',
	'js' => 'dist/view.bundle.js',
	'namespace' => 'BX.UI.FormElements',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.entity-selector',
		'ui.forms',
		'ui.info-helper',
		'ui.section',
		'ui.switcher',
	],
	'skip_core' => false,
];