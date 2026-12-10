<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Plain vanilla asset without a build step: it must work with no kernel around, both on the public
// page and in the editor.
return [
	'js' => 'script.js',
	'skip_core' => true,
];
