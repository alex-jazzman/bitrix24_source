<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/templates.bundle.js',
    'css' => './dist/templates.bundle.css',
    'rel' => [
		'main.core',
		'main.date',
		'main.popup',
		'note.client',
		'note.ui.action-menu',
		'note.ui.avatar-stack',
		'note.ui.excerpt',
		'note.ui.loader',
		'note.ui.notify',
		'note.ui.theme-context',
		'ui.buttons',
		'ui.hint',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.dialog',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
