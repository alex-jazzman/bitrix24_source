<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/banner-dispatcher.bundle.css',
	'js' => 'dist/banner-dispatcher.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'ui.auto-launch',
	],
	'skip_core' => false,
];
