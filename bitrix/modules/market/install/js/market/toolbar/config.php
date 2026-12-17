<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/toolbar.bundle.css',
	'js' => 'dist/toolbar.bundle.js',
	'rel' => [
		'main.core',
		'main.popup',
		'market.ai-search-event',
		'market.application-limit-status',
		'market.market-links',
		'market.rating-stars',
		'ui.design-tokens',
		'ui.forms',
		'ui.icon-set.api.vue',
		'ui.icon-set.main',
		'ui.vue3.components.rich-loc',
	],
	'skip_core' => false,
];