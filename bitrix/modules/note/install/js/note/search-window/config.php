<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/search-window.bundle.js',
    'css' => './dist/search-window.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'main.loader',
		'note.analytics',
		'note.client',
		'note.ui.avatar-stack',
		'note.ui.document-history',
		'note.ui.excerpt',
		'note.ui.loader',
		'note.ui.mobile-bridge',
		'note.ui.theme-context',
		'ui.icon-set',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.dialog',
		'ui.system.skeleton.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
