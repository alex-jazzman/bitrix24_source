<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/history.bundle.js',
	'css' => './dist/history.bundle.css',
	'rel' => [
		'im.v2.application.core',
		'im.v2.component.dialog.chat',
		'im.v2.component.elements.avatar',
		'im.v2.component.elements.chat-title',
		'im.v2.const',
		'im.v2.css.tokens',
		'im.v2.lib.logger',
		'im.v2.lib.opener',
		'im.v2.lib.theme',
		'im.v2.lib.utils',
		'imopenlines.v2.component.vote-head',
		'imopenlines.v2.css.tokens',
		'imopenlines.v2.provider.service',
		'main.core',
		'main.sidepanel',
		'ui.icon-set.api.vue',
	],
	'skip_core' => false,
];
