<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/markup-editor.bundle.js',
    'css' => './dist/markup-editor.bundle.css',
    'rel' => [
		'landing.copilot.generation-observer',
		'landing.customcode',
		'landing.env',
		'landing.history',
		'landing.pageobject',
		'main.core',
		'main.core.events',
		'ui.notification',
		'visualeditor.editor',
	],
    'skip_core' => false,
];
