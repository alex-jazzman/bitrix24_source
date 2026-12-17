<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) {
	die();
}

return [
	'css' => 'dist/call-invite.bundle.css',
	'js' => 'dist/call-invite.bundle.js',
	'rel' => [
		'call.lib.call-manager',
		'im.public',
		'im.v2.component.elements.button',
		'im.v2.component.message.base',
		'im.v2.component.message.elements',
		'im.v2.const',
		'im.v2.lib.permission',
		'im.v2.lib.utils',
		'main.core',
		'ui.vue3',
	],
	'skip_core' => false,
];