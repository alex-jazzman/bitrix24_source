<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' =>[
		'/bitrix/js/ui/vue/components/socialvideo/dist/socialvideo.bundle.js',
	],
	'css' => [
		'/bitrix/js/ui/vue/components/socialvideo/dist/socialvideo.bundle.css',
	],
	'namespace' => '',
	'rel' => [
		'main.polyfill.core',
		'main.core.events',
		'ui.fonts.opensans',
		'ui.vue',
		'ui.vue.directives.lazyload',
	],
	'skip_core' => true,
];