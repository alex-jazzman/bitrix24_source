<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/markdown-editor.bundle.js',
    'css' => './dist/markdown-editor.bundle.css',
    'rel' => [
		'main.core',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.system.checkbox',
		'ui.system.input',
	],
    'skip_core' => false,
];
