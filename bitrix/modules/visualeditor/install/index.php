<?php

use Bitrix\Main\Localization\Loc;

Loc::loadMessages(__FILE__);

class visualeditor extends CModule
{
	public $MODULE_ID = 'visualeditor';
	public $MODULE_VERSION;
	public $MODULE_VERSION_DATE;
	public $MODULE_NAME;
	public $MODULE_DESCRIPTION;

	public function __construct()
	{
		$arModuleVersion = [];

		include __DIR__ . '/version.php';

		$this->MODULE_VERSION = $arModuleVersion['VERSION'];
		$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];
		$this->MODULE_NAME = Loc::getMessage('VISUALEDITOR_INSTALL_NAME');
		$this->MODULE_DESCRIPTION = Loc::getMessage('VISUALEDITOR_INSTALL_DESCRIPTION');
	}

	public function DoInstall(): void
	{
		$this->InstallFiles();
		$this->InstallDB();
	}

	public function DoUninstall(): void
	{
		$this->UnInstallFiles();
		UnRegisterModule($this->MODULE_ID);
	}

	public function InstallDB(): bool
	{
		RegisterModule($this->MODULE_ID);

		return true;
	}

	public function InstallFiles(): bool
	{
		return CopyDirFiles(__DIR__ . '/js', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/js', true, true);
	}

	public function UnInstallFiles(): bool
	{
		return DeleteDirFilesEx('/bitrix/js/' . $this->MODULE_ID . '/');
	}
}
