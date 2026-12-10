<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/task.bundle.css',
	'js' => 'dist/task.bundle.js',
	'rel' => [
		'bizproc.types',
		'main.core',
		'ui.buttons',
		'ui.icon-set.api.core',
	],
	'skip_core' => false,
];