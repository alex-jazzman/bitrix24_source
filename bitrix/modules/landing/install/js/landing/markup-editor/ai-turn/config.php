<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/ai-turn.bundle.js',
    'css' => './dist/ai-turn.bundle.css',
    'rel' => [
		'main.core',
		'ui.a11y',
		'ui.buttons',
		'ui.design-tokens',
		'ui.notification',
		'ui.page-context',
	],
    'skip_core' => false,
];
