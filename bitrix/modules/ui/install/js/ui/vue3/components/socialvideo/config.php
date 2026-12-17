<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' =>[
		'./dist/socialvideo.bundle.js',
	],
	'css' => [
		'./dist/socialvideo.bundle.css',
	],
	'namespace' => 'BX.Vue3.Components',
	'rel' => [
		'main.polyfill.core',
		'main.core.events',
		'ui.fonts.opensans',
		'ui.vue3.directives.lazyload',
	],
	'skip_core' => true,
];