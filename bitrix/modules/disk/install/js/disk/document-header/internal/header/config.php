<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/header.bundle.js',
    'css' => './dist/header.bundle.css',
    'namespace' => 'BX.Disk.DocumentHeaderInternal',
    'rel' => [
		'disk.document-header',
		'main.core',
		'main.loader',
		'ui.a11y',
		'ui.analytics',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.main',
		'ui.icon-set.outline',
		'ui.notification-panel',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.directives.hint',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
];
