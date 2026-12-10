<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/document-toc.bundle.js',
    'css' => './dist/document-toc.bundle.css',
    'rel' => [
		'main.core',
		'ui.icon-set.outline',
		'ui.vue3',
	],
    'skip_core' => false,
];
