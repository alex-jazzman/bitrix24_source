<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/marketplace.bundle.css',
	'js' => 'dist/marketplace.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'salescenter.manager',
		'salescenter.tile',
	],
	'skip_core' => false,
];