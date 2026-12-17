<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/avatar.bundle.css',
	'js' => 'dist/avatar.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'ui.design-tokens.air',
	],
	'skip_core' => false,
];