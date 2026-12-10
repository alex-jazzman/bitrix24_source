<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/create-chat-button.bundle.css',
	'js' => 'dist/create-chat-button.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'im.v2.component.elements.loader',
		'im.v2.css.classes',
		'im.v2.lib.feature',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.vue3',
	],
	'skip_core' => true,
];