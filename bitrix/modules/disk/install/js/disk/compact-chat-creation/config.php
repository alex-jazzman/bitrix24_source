<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/compact-chat-creation.bundle.js',
    'css' => './dist/compact-chat-creation.bundle.css',
    'rel' => [
		'main.core',
		'main.popup',
		'ui.entity-selector',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
