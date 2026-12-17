<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/uploader.bundle.css',
	'js' => 'dist/uploader.bundle.js',
	'namespace' => 'BX.UI.Stamp',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.loader',
		'ui.buttons',
		'ui.dialogs.messagebox',
		'ui.draganddrop.draggable',
		'ui.sidepanel.layout',
		'ui.uploader.core',
	],
	'skip_core' => false,
];