<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/editor.bundle.js',
    'css' => './dist/editor.bundle.css',
    'rel' => [
		'main.core',
		'tasks.v2.lib.check-list-bb-code',
		'ui.lexical.core',
		'ui.lexical.link',
		'ui.lexical.selection',
		'ui.lexical.utils',
		'ui.text-editor',
	],
    'skip_core' => false,
];
