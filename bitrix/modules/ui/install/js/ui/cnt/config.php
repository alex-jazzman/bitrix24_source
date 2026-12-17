<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	"css" => ["ui.cnt.css", 'dist/cnt.bundle.css'],
	'js' => 'dist/cnt.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'ui.design-tokens.air',
		'ui.fonts.opensans',
	],
	'skip_core' => false,
];
