<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/vibecode-app-list.bundle.js',
	'rel' => [
		'main.polyfill.core',
		'im.v2.component.list.items.base',
		'im.v2.component.list.items.elements.active-call-list',
		'im.v2.component.list.items.elements.empty-state',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.draft',
		'im.v2.lib.logger',
		'im.v2.lib.menu',
		'im.v2.lib.recent',
		'im.v2.lib.vibecode-catalog',
		'im.v2.provider.service.recent',
		'ui.system.skeleton.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => true,
];
