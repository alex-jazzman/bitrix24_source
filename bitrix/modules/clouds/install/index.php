<?php
IncludeModuleLangFile(__FILE__);

if (class_exists('clouds'))
{
	return;
}
class clouds extends CModule
{
	public $MODULE_ID = 'clouds';
	public $MODULE_VERSION;
	public $MODULE_VERSION_DATE;
	public $MODULE_NAME;
	public $MODULE_DESCRIPTION;
	public $MODULE_CSS;
	public $MODULE_GROUP_RIGHTS = 'Y';
	public $errors = false;

	public function __construct()
	{
		/** @var array{VERSION: string, VERSION_DATE: string} $arModuleVersion */
		$arModuleVersion = [];
		include __DIR__ . '/version.php';

		$this->MODULE_VERSION = $arModuleVersion['VERSION'];
		$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];

		$this->MODULE_NAME = GetMessage('CLO_MODULE_NAME');
		$this->MODULE_DESCRIPTION = GetMessage('CLO_MODULE_DESCRIPTION');
	}

	public function GetModuleTasks()
	{
		return [
			'clouds_denied' => [
				'LETTER' => 'D',
				'BINDING' => 'module',
				'OPERATIONS' => [
				],
			],
			'clouds_browse' => [
				'LETTER' => 'F',
				'BINDING' => 'module',
				'OPERATIONS' => [
					'clouds_browse',
				],
			],
			'clouds_upload' => [
				'LETTER' => 'U',
				'BINDING' => 'module',
				'OPERATIONS' => [
					'clouds_browse',
					'clouds_upload',
				],
			],
			'clouds_full_access' => [
				'LETTER' => 'W',
				'BINDING' => 'module',
				'OPERATIONS' => [
					'clouds_browse',
					'clouds_upload',
					'clouds_config',
				],
			],
		];
	}

	public function InstallDB($arParams = [])
	{
		global $APPLICATION;
		$this->errors = false;

		$migrationResult = $this->installMigrations();
		if (!$migrationResult->isSuccess())
		{
			$this->errors = $migrationResult->getErrorMessages();
			$APPLICATION->ThrowException(implode('<br>', $this->errors));
			return false;
		}

		$this->InstallTasks();

		RegisterModule('clouds');
		CModule::IncludeModule('clouds');

		return true;
	}

	public function UnInstallDB($arParams = [])
	{
		global $APPLICATION;
		$this->errors = false;

		$dropTables = !array_key_exists('save_tables', $arParams) || $arParams['save_tables'] != 'Y';

		if ($dropTables)
		{
			$this->UnInstallTasks();
		}

		$migrationResult = $this->uninstallMigrations($dropTables);
		if (!$migrationResult->isSuccess())
		{
			$this->errors = $migrationResult->getErrorMessages();
		}

		UnRegisterModule('clouds');

		if (!defined('BX_CLOUDS_UNINSTALLED'))
		{
			define('BX_CLOUDS_UNINSTALLED', true);
		}

		if ($this->errors !== false)
		{
			$APPLICATION->ThrowException(implode('<br>', $this->errors));
			return false;
		}

		return true;
	}

	public function InstallEvents()
	{
		return true;
	}

	public function UnInstallEvents()
	{
		return true;
	}

	public function InstallFiles($arParams = [])
	{
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/clouds/install/admin', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/admin');
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/clouds/install/themes', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/themes', true, true);
		return true;
	}

	public function UnInstallFiles()
	{
		DeleteDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/clouds/install/admin/', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/admin');
		DeleteDirFiles($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/clouds/install/themes/.default/', $_SERVER['DOCUMENT_ROOT'] . '/bitrix/themes/.default');
		return true;
	}

	public function DoInstall()
	{
		global $APPLICATION, $step, $USER, $errors;
		if ($USER->IsAdmin())
		{
			$step = intval($step);
			if ($step < 2)
			{
				$APPLICATION->IncludeAdminFile(GetMessage('CLO_INSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/clouds/install/step1.php');
			}
			elseif ($step == 2)
			{
				if ($this->InstallDB())
				{
					$this->InstallFiles();
				}
				$errors = $this->errors;
				$APPLICATION->IncludeAdminFile(GetMessage('CLO_INSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/clouds/install/step2.php');
			}
		}
	}

	public function DoUninstall()
	{
		global $APPLICATION, $step, $USER, $errors;
		if ($USER->IsAdmin())
		{
			$step = intval($step);
			if ($step < 2)
			{
				$APPLICATION->IncludeAdminFile(GetMessage('CLO_UNINSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/clouds/install/unstep1.php');
			}
			elseif ($step == 2)
			{
				$this->UnInstallDB([
					'save_tables' => $_REQUEST['save_tables'],
				]);
				$this->UnInstallFiles();
				$errors = $this->errors;
				$APPLICATION->IncludeAdminFile(GetMessage('CLO_UNINSTALL_TITLE'), $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/clouds/install/unstep2.php');
			}
		}
	}

	public static function OnGetTableSchema()
	{
		return [
			'clouds' => [
				'b_clouds_file_bucket' => [
					'ID' => [
						'b_clouds_file_bucket' => 'FAILOVER_BUCKET_ID',
						'b_clouds_file_upload' => 'BUCKET_ID',
						'b_clouds_copy_queue' => 'SOURCE_BUCKET_ID',
						'b_clouds_copy_queue^' => 'TARGET_BUCKET_ID',
						'b_clouds_delete_queue' => 'BUCKET_ID',
						'b_clouds_rename_queue' => 'BUCKET_ID',
						'b_clouds_file_save' => 'BUCKET_ID',
					]
				],
			],
			'main' => [
				'b_file' => [
					'ID' => [
						'b_clouds_file_resize' => 'FILE_ID',
					]
				],
			],
		];
	}
}
