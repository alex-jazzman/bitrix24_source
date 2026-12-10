<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/a11y.bundle.js',
    'css' => './dist/a11y.bundle.css',
    'rel' => [
		'main.core',
		'ui.a11y',
		'ui.design-tokens',
	],
    'skip_core' => false,
];
