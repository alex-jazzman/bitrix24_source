<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/sync-calls-page.bundle.js',
    'css' => './dist/sync-calls-page.bundle.css',
    'rel' => [
		'main.polyfill.core',
		'call.component.ui.avatar',
		'call.component.ui.icon',
		'call.component.ui.popup',
		'main.polyfill.intersectionobserver',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.vue3',
		'ui.vue3.pinia',
	],
    'skip_core' => true,
];
