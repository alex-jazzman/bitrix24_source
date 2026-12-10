<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/settings-content.bundle.css',
	'js' => 'dist/settings-content.bundle.js',
	'rel' => [
		'im.public',
		'im.v2.application.core',
		'im.v2.component.dialog.chat',
		'im.v2.component.elements.hint',
		'im.v2.component.message.elements',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.confirm',
		'im.v2.lib.demo',
		'im.v2.lib.desktop-api',
		'im.v2.lib.feature',
		'im.v2.lib.feedback',
		'im.v2.lib.helpdesk',
		'im.v2.lib.logger',
		'im.v2.lib.sound-notification',
		'im.v2.lib.theme',
		'im.v2.lib.utils',
		'im.v2.provider.service.settings',
		'main.core',
		'ui.forms',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.reaction.item',
		'ui.reaction.item.vue',
		'ui.reaction.picker',
		'ui.system.typography.vue',
	],
	'skip_core' => false,
];
