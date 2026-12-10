<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/sidebar.bundle.js',
	'css' => 'dist/sidebar.bundle.css',
	'namespace' => 'BX.Note.Sidebar',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'main.sidepanel',
		'note.analytics',
		'note.client',
		'note.core',
		'note.permissions',
		'note.ui.action-menu',
		'note.ui.collection-picker',
		'note.ui.document-history',
		'note.ui.loader',
		'note.ui.mobile-bridge',
		'note.ui.notify',
		'note.ui.theme-context',
		'pull.client',
		'ui.a11y',
		'ui.buttons',
		'ui.cnt',
		'ui.dialogs.messagebox',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.notification',
		'ui.system.checkbox',
		'ui.system.dialog',
		'ui.system.tooltip',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
];
