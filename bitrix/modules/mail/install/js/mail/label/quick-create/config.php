<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/quick-create.bundle.js',
    'css' => './dist/quick-create.bundle.css',
    'rel' => [
		'mail.label.core',
		'mail.label.form-controls',
		'main.core',
		'ui.a11y',
		'ui.buttons',
		'ui.system.dialog',
		'ui.system.input',
		'ui.system.menu',
	],
    'skip_core' => false,
];
