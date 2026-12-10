<?php

$migration = \Bitrix\Main\UpdateSystem\Migration::getInstance();
$event = $migration->event();

$event
	->registerCompatible('main', 'OnGroupDelete', 'CFileman', 'OnGroupDelete')
	->registerCompatible('main', 'OnPanelCreate', 'CFileman', 'OnPanelCreate')
	->registerCompatible('main', 'OnModuleUpdate', 'CFileman', 'OnModuleUpdate')
	->registerCompatible('main', 'OnModuleInstalled', 'CFileman', 'ClearComponentsListCache')
	->registerCompatible('iblock', 'OnIBlockPropertyBuildList', 'CIBlockPropertyMapGoogle', 'GetUserTypeDescription')
	->registerCompatible('iblock', 'OnIBlockPropertyBuildList', 'CIBlockPropertyMapYandex', 'GetUserTypeDescription')
	->registerCompatible('iblock', 'OnIBlockPropertyBuildList', 'CIBlockPropertyVideo', 'GetUserTypeDescription')
	->registerCompatible('main', 'OnUserTypeBuildList', 'CUserTypeVideo', 'GetUserTypeDescription')
	->registerCompatible('main', 'OnEventLogGetAuditTypes', 'CEventFileman', 'GetAuditTypes')
	->registerCompatible('main', 'OnEventLogGetAuditHandlers', 'CEventFileman', 'MakeFilemanObject')
;

$mode = $migration->context()->getDatabaseUpdateMode();

// Sort 154 keeps the address userfield after the location module handlers; the migration
// event API has no sort parameter, so this subscription stays on the legacy calls.
if ($mode === \Bitrix\Main\UpdateSystem\Migration\DatabaseUpdateMode::ModuleInstall)
{
	RegisterModuleDependences("main", "OnUserTypeBuildList", "fileman", "\\Bitrix\\Fileman\\UserField\\Address", "getUserTypeDescription", 154);
}
elseif ($mode === \Bitrix\Main\UpdateSystem\Migration\DatabaseUpdateMode::ModuleUninstall)
{
	UnRegisterModuleDependences("main", "OnUserTypeBuildList", "fileman", "\\Bitrix\\Fileman\\UserField\\Address", "getUserTypeDescription");
}
