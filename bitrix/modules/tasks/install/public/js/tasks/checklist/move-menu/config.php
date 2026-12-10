<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/move-menu.bundle.css',
	'js' => 'dist/move-menu.bundle.js',
	'rel' => [
		'main.core',
		'main.popup',
		'tasks.checklist',
		'ui.a11y',
	],
	'skip_core' => false,
];
