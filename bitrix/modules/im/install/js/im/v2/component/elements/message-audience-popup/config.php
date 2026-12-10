<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/message-audience-popup.bundle.js',
    'css' => './dist/message-audience-popup.bundle.css',
    'rel' => [
		'im.v2.component.elements.avatar',
		'im.v2.component.elements.chat-title',
		'im.v2.component.elements.loader',
		'im.v2.component.elements.popup',
		'im.v2.const',
		'im.v2.lib.date-formatter',
		'im.v2.lib.rest',
		'im.v2.lib.user',
		'im.v2.lib.utils',
		'main.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.reaction.item.vue',
		'ui.vue3',
	],
    'skip_core' => false,
];
