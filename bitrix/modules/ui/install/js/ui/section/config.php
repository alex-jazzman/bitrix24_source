<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/section.bundle.css',
	'js' => 'dist/section.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'main.popup',
	],
	'skip_core' => false,
];