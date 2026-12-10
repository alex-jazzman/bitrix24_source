<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/search-results.bundle.js',
	'css' => './dist/search-results.bundle.css',
	'rel' => [
		'im.public',
		'im.v2.component.elements.avatar',
		'im.v2.component.search',
		'im.v2.const',
		'im.v2.lib.date-formatter',
		'im.v2.lib.feature',
		'im.v2.lib.layout',
		'im.v2.lib.logger',
		'im.v2.lib.notifier',
		'im.v2.lib.utils',
		'im.v2.provider.service.message-search',
		'main.core',
		'ui.a11y',
		'ui.system.menu.vue',
		'ui.system.skeleton.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.avatar',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
];
