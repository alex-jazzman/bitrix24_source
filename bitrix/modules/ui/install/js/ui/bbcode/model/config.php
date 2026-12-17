<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/model.bundle.css',
	'js' => 'dist/model.bundle.js',
	'namespace' => 'BX.UI.BBCode',
	'rel' => [
		'main.core',
		'ui.bbcode.encoder',
	],
	'skip_core' => false,
];
