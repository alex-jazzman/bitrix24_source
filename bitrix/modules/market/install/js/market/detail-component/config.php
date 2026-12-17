<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/detail-component.bundle.css',
	'js' => 'dist/detail-component.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'market.ai-search-event',
		'market.install-store',
		'market.list-item',
		'market.popup-request-install',
		'market.popup-uninstall',
		'market.rating',
		'market.rating-stars',
		'market.scope-list',
		'market.slider',
		'market.uninstall-store',
		'market.version-history',
		'ui.design-tokens',
		'ui.ears',
		'ui.icon-set.api.vue',
		'ui.vue3',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
