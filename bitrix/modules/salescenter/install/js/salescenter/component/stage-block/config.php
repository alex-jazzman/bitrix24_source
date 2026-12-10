<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/stage-block.bundle.css',
	'js' => 'dist/stage-block.bundle.js',
	'rel' => [
		'main.core',
		'salescenter.a11y',
		'salescenter.marketplace',
		'ui.a11y',
	],
	'skip_core' => false,
];