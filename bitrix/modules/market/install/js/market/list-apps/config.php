<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/list-apps.bundle.css',
	'js' => 'dist/list-apps.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.polyfill.intersectionobserver',
		'market.application-limit-status',
		'market.categories',
		'market.install-store',
		'market.list-item',
		'market.market-links',
		'ui.ears',
		'ui.vue3',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];