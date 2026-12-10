<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/popup-with-header.bundle.css',
	'js' => 'dist/popup-with-header.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.loader',
		'main.popup',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.info-helper',
		'ui.popup-with-header',
		'ui.popupcomponentsmaker',
		'ui.progressround',
		'ui.system.typography',
	],
	'skip_core' => false,
];