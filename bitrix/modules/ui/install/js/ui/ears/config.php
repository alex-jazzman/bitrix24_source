<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/ears.bundle.css',
	'js' => 'dist/ears.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'main.core.events',
	],
	'skip_core' => false,
];