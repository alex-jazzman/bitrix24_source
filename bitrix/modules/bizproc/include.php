<?php

require_once __DIR__.'/autoload.php';

if (file_exists(__DIR__ . '/dev/env/include.php'))
{
	require_once __DIR__ . '/dev/env/include.php';
}

if (is_dir(__DIR__ . '/dev'))
{
	\Bitrix\Main\Loader::registerNamespace('Bitrix\\Bizproc\\Controller\\Dev', __DIR__ . '/dev');
}

\Bitrix\Bizproc\Internal\Config\DesignerV2Feature::scheduleLegacyOptionSync();

CJSCore::RegisterExt('bp_selector', array(
	'js' => '/bitrix/js/bizproc/bp_selector.js',
	'css' => '/bitrix/js/bizproc/css/bp_selector.css',
	'lang' => '/bitrix/modules/bizproc/lang/'.LANGUAGE_ID.'/install/js/bp_selector.php',
	'rel' => array('core', 'popup', 'translit'),
	'oninit' => function()
	{
		$functions = \Bitrix\Bizproc\Calc\Functions::getList();
		array_walk(
			$functions,
			function(&$func, $name)
			{
				$func = [
					'name' => $name,
					'args' => $func['args'] ?? false,
					'description' => $func['description'] ?? ''
				];
			}
		);

		$settings = ['functions' => array_values($functions)];

		if (\Bitrix\Main\Loader::includeModule('ui'))
		{
			$settings['systemValues'] = \Bitrix\Bizproc\Integration\UI\EntitySelector\SystemProvider::getSystemValues();
		}

		return ['settings' => $settings];
	},
));

CJSCore::RegisterExt('bp_starter', array(
	'js' => '/bitrix/js/bizproc/starter.js',
	//'css' => '/bitrix/js/bizproc/css/starter.css',
	//'lang' => '/bitrix/modules/bizproc/lang/'.LANGUAGE_ID.'/install/js/starter.php',
	'rel' => ['bizproc.workflow.starter'],
));

CJSCore::RegisterExt('bp_user_selector', array(
	'js' => '/bitrix/js/bizproc/user_selector.js',
	//'css' => '/bitrix/js/bizproc/css/starter.css',
	'lang' => '/bitrix/modules/bizproc/lang/'.LANGUAGE_ID.'/install/js/user_selector.php',
	'rel' => ['core', 'popup', 'socnetlogdest', 'bp_field_type', 'ui.entity-selector'],
));

CJSCore::RegisterExt('bp_field_type', array(
	'js' => '/bitrix/js/bizproc/fieldtype.js',
	'css' => '/bitrix/js/bizproc/css/fieldtype.css',
	'lang' => '/bitrix/modules/bizproc/lang/'.LANGUAGE_ID.'/install/js/fieldtype.php',
	'rel' => [
		'core',
		'ui.design-tokens',
		'popup',
		'socnetlogdest',
		'bp_user_selector',
		'ui.dialogs.messagebox',
		'date',
	],
	'oninit' => function()
	{
		\Bitrix\Main\Loader::includeModule('socialnetwork');
	},
));
