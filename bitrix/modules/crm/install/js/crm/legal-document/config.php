<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/legal-document.bundle.js',
    'css' => './dist/legal-document.bundle.css',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'main.sidepanel',
		'ui.system.input.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
	],
    'skip_core' => false,
];
