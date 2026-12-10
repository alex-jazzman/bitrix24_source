<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/sync-calls-page.bundle.js',
    'css' => './dist/sync-calls-page.bundle.css',
    'rel' => [
		'call.component.view.sync-calls-page',
		'call.plugin.loc',
		'main.core',
		'main.date',
		'ui.a11y',
		'ui.vue3',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
];
