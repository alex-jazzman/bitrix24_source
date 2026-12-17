<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/label.bundle.css',
	'js' => 'dist/label.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'main.loader',
		'ui.design-tokens',
		'ui.fonts.opensans',
		'ui.icon-set.api.core',
		'ui.icon-set.main',
	],
	'skip_core' => false,
];