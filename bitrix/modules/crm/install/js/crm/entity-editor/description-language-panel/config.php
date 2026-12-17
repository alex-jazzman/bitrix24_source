<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/description-language-panel.bundle.js',
    'css' => './dist/description-language-panel.bundle.css',
    'rel' => [
		'main.core',
		'ui.alerts',
		'ui.buttons',
		'ui.forms',
		'ui.sidepanel.layout',
		'ui.system.label',
	],
    'skip_core' => false,
];
