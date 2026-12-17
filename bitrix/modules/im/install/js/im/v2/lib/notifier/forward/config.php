<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/forward.bundle.js',
    'css' => './dist/forward.bundle.css',
    'rel' => [
		'im.v2.application.core',
		'im.v2.component.elements.avatar',
		'im.v2.component.elements.chat-title',
		'im.v2.component.elements.loader',
		'im.v2.css.tokens',
		'main.core',
		'ui.a11y',
		'ui.buttons',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.system.dialog',
		'ui.system.illustration.vue',
		'ui.system.typography.vue',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
