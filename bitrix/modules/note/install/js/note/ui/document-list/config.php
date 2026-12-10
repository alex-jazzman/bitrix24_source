<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/document-list.bundle.js',
	'css' => './dist/document-list.bundle.css',
	'namespace' => 'BX.Note.Ui',
	'rel' => [
		'main.core',
		'main.date',
		'note.ui.avatar-stack',
		'note.ui.loader',
		'note.ui.theme-context',
		'ui.action-panel',
		'ui.cnt',
		'ui.hint',
		'ui.icon-set.actions',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.typography',
		'ui.vue3',
		'ui.vue3.components.counter',
	],
	'skip_core' => false,
];
