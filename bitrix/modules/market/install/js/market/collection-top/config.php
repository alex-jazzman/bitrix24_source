<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/collection-top.bundle.css',
	'js' => 'dist/collection-top.bundle.js',
	'rel' => [
		'main.core',
		'market.market-links',
		'market.rating-stars',
		'ui.ears',
	],
	'skip_core' => false,
];