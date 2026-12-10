<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/scheduled-message-picker.bundle.js',
    'css' => './dist/scheduled-message-picker.bundle.css',
    'rel' => [
		'im.v2.component.elements.air-popup',
		'im.v2.lib.scheduled-message',
		'main.core',
		'ui.date-picker',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
