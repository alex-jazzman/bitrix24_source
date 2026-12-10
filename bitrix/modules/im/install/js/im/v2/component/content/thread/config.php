<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/registry.bundle.css',
	'js' => 'dist/registry.bundle.js',
	'rel' => [
		'im.v2.application.core',
		'im.v2.component.dialog.chat',
		'im.v2.component.elements.avatar',
		'im.v2.component.elements.button',
		'im.v2.component.elements.user-list-popup',
		'im.v2.component.message-list',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.channel',
		'im.v2.lib.logger',
		'im.v2.lib.menu',
		'im.v2.lib.message-component',
		'im.v2.lib.permission',
		'im.v2.lib.user',
		'im.v2.lib.utils',
		'im.v2.provider.service.chat',
		'im.v2.provider.service.comments',
		'main.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.chip.vue',
		'ui.vue3',
	],
	'skip_core' => false,
];
