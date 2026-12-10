<?php

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => [
		'./dist/router.bundle.js',
	],
	'rel' => [
		'main.polyfill.core',
		'im.public',
		'im.v2.application.core',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.channel',
		'im.v2.lib.utils',
		'im.v2.provider.service.chat',
		'im.v2.provider.service.message',
		'ui.vue3',
	],
	'skip_core' => true,
];
