<?php

use Bitrix\Main\Localization\Loc;


class CallMobile extends \CModule
{
	public $MODULE_ID = 'callmobile';

	public function __construct()
	{
		$arModuleVersion = [];
		include(__DIR__ . '/version.php');

		if (is_array($arModuleVersion) && $arModuleVersion['VERSION'] && $arModuleVersion['VERSION_DATE'])
		{
			$this->MODULE_VERSION = $arModuleVersion['VERSION'];
			$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];
		}

		$this->MODULE_NAME = Loc::getMessage('CALLMOBILE_MODULE_NAME');
		$this->MODULE_DESCRIPTION = Loc::getMessage('CALLMOBILE_MODULE_DESCRIPTION');
	}

	public function installDB()
	{
		global $APPLICATION;

		\Bitrix\Main\ModuleManager::registerModule($this->MODULE_ID);

		$migrationResult = $this->installMigrations();
		if (!$migrationResult->isSuccess())
		{
			// migrations run after the registration, so roll it back to avoid a half-installed module
			\Bitrix\Main\ModuleManager::unRegisterModule($this->MODULE_ID);
			$APPLICATION->throwException($this->formatMigrationErrors($migrationResult));

			return false;
		}

		return true;
	}

	public function uninstallDB()
	{
		global $APPLICATION;

		$migrationResult = $this->uninstallMigrations(false);
		if (!$migrationResult->isSuccess())
		{
			$APPLICATION->throwException($this->formatMigrationErrors($migrationResult));

			return false;
		}

		\Bitrix\Main\ModuleManager::unRegisterModule($this->MODULE_ID);

		return true;
	}

	// admin messages render migration errors as raw HTML, so the texts are escaped here
	private function formatMigrationErrors(\Bitrix\Main\Result $result): string
	{
		return implode('<br>', array_map('htmlspecialcharsbx', $result->getErrorMessages()));
	}

	public function installFiles()
	{
		CopyDirFiles(
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/callmobile/install/mobileapp/',
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/mobileapp/',
			true,
			true
		);

		return true;
	}

	public function uninstallFiles(): void
	{
		DeleteDirFilesEx('/bitrix/mobileapp/' . $this->MODULE_ID);
	}

	private function installDependencies()
	{
		if (!\Bitrix\Main\ModuleManager::isModuleInstalled('mobile'))
		{
			$moduleClass = new \CModule();
			if ($mobile = $moduleClass->CreateModuleObject('mobile'))
			{
				$mobile->InstallFiles();
				$mobile->InstallDB();
			}
		}
	}

	public function doInstall()
	{
		global $USER, $APPLICATION;

		if (!$USER->isAdmin())
		{
			return;
		}

		if ($this->installDB())
		{
			$this->installFiles();
			$this->installDependencies();
		}

		$APPLICATION->IncludeAdminFile(
			Loc::getMessage('CALLMOBILE_INSTALL_TITLE'),
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/' . $this->MODULE_ID . '/install/step1.php'
		);
	}

	public function doUninstall()
	{
		global $USER, $APPLICATION, $step;

		if (!$USER->isAdmin())
		{
			return;
		}

		$step = (int)$step;
		if($step < 2)
		{
			$APPLICATION->IncludeAdminFile(
				Loc::getMessage('CALLMOBILE_UNINSTALL_TITLE'),
				$_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/' . $this->MODULE_ID . '/install/unstep1.php'
			);
		}
		elseif($step === 2)
		{
			if ($this->uninstallDB())
			{
				$this->uninstallFiles();
			}

			$APPLICATION->IncludeAdminFile(
				Loc::getMessage('CALLMOBILE_UNINSTALL_TITLE'),
				$_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/' . $this->MODULE_ID . '/install/unstep2.php'
			);
		}
	}
}
