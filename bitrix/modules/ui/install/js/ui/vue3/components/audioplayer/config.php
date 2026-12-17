<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' =>[
		'./dist/audioplayer.bundle.js',
	],
	'css' => [
		'./dist/audioplayer.bundle.css',
	],
	'namespace' => 'BX.Vue3.Components',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.popup',
		'ui.design-tokens.air',
		'ui.fonts.opensans',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
];