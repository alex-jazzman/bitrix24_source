<?php

use Bitrix\Main\Config\Option;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\ModuleManager;

Loc::loadMessages(__FILE__);

class tasks extends CModule
{
	var $MODULE_ID = 'tasks';
	var $MODULE_VERSION;
	var $MODULE_VERSION_DATE;
	var $MODULE_NAME;
	var $MODULE_DESCRIPTION;
	var $MODULE_CSS;
	var $errors;

	public function __construct()
	{
		$arModuleVersion = [];

		include(__DIR__.'/version.php');

		if (is_array($arModuleVersion) && array_key_exists('VERSION', $arModuleVersion))
		{
			$this->MODULE_VERSION = $arModuleVersion['VERSION'];
			$this->MODULE_VERSION_DATE = $arModuleVersion['VERSION_DATE'];
		}
		$this->MODULE_NAME = Loc::getMessage('TASKS_MODULE_NAME');
		$this->MODULE_DESCRIPTION = Loc::getMessage('TASKS_MODULE_DESC');
	}

	function InstallDB($arParams = [])
	{
		global $DB, $APPLICATION;
		$this->errors = false;

		$migrationResult = $this->installMigrations();
		if (!$migrationResult->isSuccess())
		{
			$this->errors = $migrationResult->getErrorMessages();
		}

		$APPLICATION->ResetException();
		if ($this->errors !== false)
		{
			$APPLICATION->ThrowException(implode("<br>", $this->errors));
			return false;
		}

		RegisterModule("tasks");

		$this->InstallTasks();

		CModule::includeModule('tasks');

		\Bitrix\Tasks\Internals\DataBase\CrmItemIndex::ensure();

		(new \Bitrix\Tasks\Access\Install\AccessInstaller($DB))->install();
		(new \Bitrix\Tasks\Access\Install\Migration($DB))->migrateTemplateRights();

		$this->setOptions();

		return true;
	}

	public static function installUserFields($moduleId = 'all'): array
	{
		$errors = [];

		if (in_array($moduleId, ['all', 'disk'], true))
		{
			$errors = static::installDiskUserFields($errors);
		}
		if (in_array($moduleId, ['all', 'mail'], true))
		{
			$errors = static::installMailUserFields($errors);
		}

		return $errors;
	}

	private static function installDiskUserFields(array $errors): array
	{
		if (!IsModuleInstalled('disk'))
		{
			return $errors;
		}

		$errors = static::createFileField('TASKS_TASK', $errors);
		$errors = static::createFileField('TASKS_TASK_TEMPLATE', $errors);

		$errors = static::createChecklistFileField('TASKS_TASK_CHECKLIST', $errors);
		$errors = static::createChecklistFileField('TASKS_TASK_TEMPLATE_CHECKLIST', $errors);

		$errors = static::createScrumItemFileField('TASKS_SCRUM_ITEM', $errors);
		$errors = static::createScrumEpicFileField('TASKS_SCRUM_EPIC', $errors);

		$errors = static::createResultFileField($errors);

		return $errors;
	}

	private static function createResultFileField(array $errors): array
	{
		global $APPLICATION;
		$userField = new CUserTypeEntity();

		$fieldRes = CUserTypeEntity::getList([], ['ENTITY_ID'  => 'TASKS_TASK_RESULT', 'FIELD_NAME' => 'UF_RESULT_FILES']);
		if (!$fieldRes->Fetch())
		{
			$userFieldId = $userField->Add([
				'ENTITY_ID' => 'TASKS_TASK_RESULT',
				'FIELD_NAME' => 'UF_RESULT_FILES',
				'USER_TYPE_ID' => 'disk_file',
				'MULTIPLE' => 'Y',
				'MANDATORY' => 'N',
				'SHOW_FILTER' => 'N',
				'SHOW_IN_LIST' => 'N',
				'EDIT_IN_LIST' => 'N',
				'IS_SEARCHABLE' => 'N',
			]);

			if (!$userFieldId && ($exception = $APPLICATION->getException()))
			{
				$errors[] = $exception->getString();
			}
		}

		$fieldRes = CUserTypeEntity::getList([], ['ENTITY_ID'  => 'TASKS_TASK_RESULT', 'FIELD_NAME' => 'UF_RESULT_PREVIEW']);
		if (!$fieldRes->Fetch())
		{
			$userFieldId =  $userField->Add([
				"ENTITY_ID" => "TASKS_TASK_RESULT",
				"FIELD_NAME" => "UF_RESULT_PREVIEW",
				"XML_ID" => "UF_BLOG_POST_URL_PRV",
				"USER_TYPE_ID" => "url_preview",
				"MULTIPLE" => "N",
			]);

			if (!$userFieldId && ($exception = $APPLICATION->getException()))
			{
				$errors[] = $exception->getString();
			}
		}

		return $errors;
	}

	private static function createFileField(string $entityId, array $errors): array
	{
		global $APPLICATION;

		$userField = new CUserTypeEntity();
		$userFieldRes = CUserTypeEntity::getList(
			['ID' => 'ASC'],
			[
				'ENTITY_ID' => $entityId,
				'FIELD_NAME' => 'UF_TASK_WEBDAV_FILES',
			]
		);

		if (!$userFieldRes->Fetch())
		{
			$userFieldId = $userField->add([
				'ENTITY_ID' => $entityId,
				'FIELD_NAME' => 'UF_TASK_WEBDAV_FILES',
				'USER_TYPE_ID' => 'disk_file',
				'XML_ID' => 'TASK_WEBDAV_FILES',
				'MULTIPLE' => 'Y',
				'MANDATORY' =>  null,
				'SHOW_FILTER' => 'N',
				'SHOW_IN_LIST' =>  null,
				'EDIT_IN_LIST' =>  null,
				'IS_SEARCHABLE' =>  'Y',
				'EDIT_FORM_LABEL' => [
					'en' => 'Load files',
					'ru' => 'Загрузить файлы',
					'de' => 'Load files',
				],
			], false);

			if (!$userFieldId && ($exception = $APPLICATION->getException()))
			{
				$errors[] = $exception->getString();
			}
		}

		return $errors;
	}

	private static function createChecklistFileField(string $entityId, array $errors): array
	{
		global $APPLICATION;

		$userField = new CUserTypeEntity();
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID' => $entityId,
				'FIELD_NAME' => 'UF_CHECKLIST_FILES',
			]
		);

		if (!$userFieldRes->Fetch())
		{
			$userFieldId = $userField->Add([
				'ENTITY_ID' => $entityId,
				'FIELD_NAME' => 'UF_CHECKLIST_FILES',
				'USER_TYPE_ID' => 'disk_file',
				'MULTIPLE' => 'Y',
				'MANDATORY' => 'N',
				'SHOW_FILTER' => 'N',
				'SHOW_IN_LIST' => 'N',
				'EDIT_IN_LIST' => 'N',
				'IS_SEARCHABLE' => 'N',
			], false);

			if (!$userFieldId && ($exception = $APPLICATION->getException()))
			{
				$errors[] = $exception->getString();
			}
		}

		return $errors;
	}

	private static function createScrumItemFileField(string $entityId, array $errors): array
	{
		global $APPLICATION;

		$userField = new CUserTypeEntity();
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID' => $entityId,
				'FIELD_NAME' => 'UF_SCRUM_ITEM_FILES',
			]
		);

		if (!$userFieldRes->Fetch())
		{
			$userFieldId = $userField->Add([
				'ENTITY_ID' => $entityId,
				'FIELD_NAME' => 'UF_SCRUM_ITEM_FILES',
				'USER_TYPE_ID' => 'disk_file',
				'MULTIPLE' => 'Y',
				'MANDATORY' => 'N',
				'SHOW_FILTER' => 'N',
				'SHOW_IN_LIST' => 'N',
				'EDIT_IN_LIST' => 'N',
				'IS_SEARCHABLE' => 'N',
			], false);

			if (!$userFieldId && ($exception = $APPLICATION->getException()))
			{
				$errors[] = $exception->getString();
			}
		}

		return $errors;
	}

	private static function createScrumEpicFileField(string $entityId, array $errors): array
	{
		global $APPLICATION;

		$userField = new CUserTypeEntity();
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID' => $entityId,
				'FIELD_NAME' => 'UF_SCRUM_EPIC_FILES',
			]
		);

		if (!$userFieldRes->Fetch())
		{
			$userFieldId = $userField->Add([
				'ENTITY_ID' => $entityId,
				'FIELD_NAME' => 'UF_SCRUM_EPIC_FILES',
				'USER_TYPE_ID' => 'disk_file',
				'MULTIPLE' => 'Y',
				'MANDATORY' => 'N',
				'SHOW_FILTER' => 'N',
				'SHOW_IN_LIST' => 'N',
				'EDIT_IN_LIST' => 'N',
				'IS_SEARCHABLE' => 'N',
			], false);

			if (!$userFieldId && ($exception = $APPLICATION->getException()))
			{
				$errors[] = $exception->getString();
			}
		}

		return $errors;
	}

	private static function installMailUserFields(array $errors): array
	{
		if (!isModuleInstalled('mail'))
		{
			return $errors;
		}

		global $APPLICATION;

		$userField = new CUserTypeEntity();
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID' => 'TASKS_TASK',
				'FIELD_NAME' => 'UF_MAIL_MESSAGE',
			]
		);

		if (!$userFieldRes->Fetch())
		{
			$userFieldId = $userField->add([
				'ENTITY_ID' => 'TASKS_TASK',
				'FIELD_NAME' => 'UF_MAIL_MESSAGE',
				'USER_TYPE_ID' => 'mail_message',
				'XML_ID' => '',
				'MULTIPLE' => 'N',
				'MANDATORY' => 'N',
				'SHOW_FILTER' => 'N',
				'SHOW_IN_LIST' => 'N',
				'EDIT_IN_LIST' => 'N',
				'IS_SEARCHABLE' => 'N',
			], false);

			if (!$userFieldId && ($exception = $APPLICATION->getException()))
			{
				$errors[] = $exception->getString();
			}
		}

		return $errors;
	}

	private function setOptions(): void
	{
		$options = [
			[
				'name' => 'task_comment_allow_edit',
				'value' => 'Y',
			],
			[
				'name' => 'task_comment_allow_remove',
				'value' => 'Y',
			],
			[
				'condition' => Option::get('tasks', 'sanitize_level', 'not installed yet ))') === 'not installed yet ))',
				'name' => 'sanitize_level',
				'value' => CBXSanitizer::SECURE_LEVEL_LOW,
			],
			[
				'name' => 'tasksDisableDefaultListGroups',
				'value' => (new \Bitrix\Main\Type\DateTime())->format('Y-m-d H:i:s'),
			],
			[
				'condition' => Option::get('tasks', 'tasks_onboarding_feature_start_date', '') === '',
				'name' => 'tasks_onboarding_feature_start_date',
				'value' => (new \Bitrix\Main\Type\DateTime())->format('Y-m-d H:i:s'),
			],
			[
				'condition' => Option::get('tasks', 'crm_in_tasks_enabled', '') === '',
				'name' => 'crm_in_tasks_enabled',
				'value' => 'Y',
			],
		];
		foreach ($options as $option)
		{
			if (!isset($option['condition']) || $option['condition'])
			{
				Option::set('tasks', $option['name'], $option['value']);
			}
		}

		$this->initializeChatAvatarFeatureForInstallation();
	}

	protected function initializeChatAvatarFeatureForInstallation(): void
	{
		$previousValue = Option::getRealValue('tasks', 'chat_avatar_feature', '');
		$rollbackHandled = false;
		try
		{
			if ($previousValue === null)
			{
				Option::set('tasks', 'chat_avatar_feature', 'Y', '');
			}
			$shouldBeEnabled = \Bitrix\Tasks\Feature\ChatAvatarFeature::getExplicitValue()
				?? (Option::getRealValue('tasks', 'chat_avatar_feature', '') === 'Y');
			if (
				$shouldBeEnabled
				&& !\Bitrix\Main\Config\Feature::isEnabled(\Bitrix\Tasks\Feature\ChatAvatarFeature::class)
			)
			{
				throw new \Bitrix\Main\SystemException('Task chat avatars are disabled by a feature rule.');
			}

			$result = $this->createChatAvatarFeatureInitializer()->initialize();
			if (
				$result->isSuccess()
				&& $shouldBeEnabled
				&& !\Bitrix\Main\Config\Feature::isEnabled(\Bitrix\Tasks\Feature\ChatAvatarFeature::class)
			)
			{
				throw new \Bitrix\Main\SystemException('Task chat avatars are disabled by a feature rule.');
			}
			if (!$result->isSuccess())
			{
				if (
					$previousValue === null
					&& \Bitrix\Tasks\V2\Infrastructure\Agent\ChatAvatarFeatureInitializer::isSchedulingFailure($result)
				)
				{
					$rollbackHandled = true;
					if ($this->reconcileChatAvatarSchedulingFailure(
						static function (): void {
							Option::delete('tasks', ['name' => 'chat_avatar_feature', 'site_id' => '']);
						},
					))
					{
						return;
					}
				}

				throw new \Bitrix\Main\SystemException(
					implode('; ', $result->getErrorMessages()) ?: 'Could not initialize task chat avatars.',
				);
			}
		}
		catch (\Throwable $exception)
		{
			if ($previousValue === null && !$rollbackHandled)
			{
				Option::delete('tasks', ['name' => 'chat_avatar_feature', 'site_id' => '']);
			}

			$this->setInstallError($exception->getMessage());
		}
	}

	protected function reconcileChatAvatarSchedulingFailure(callable $rollback): bool
	{
		return \Bitrix\Tasks\V2\Infrastructure\Agent\UpdateTaskChatAvatarStepper::reconcileSchedulingFailure($rollback);
	}

	protected function createChatAvatarFeatureInitializer(): \Bitrix\Tasks\V2\Infrastructure\Agent\ChatAvatarFeatureInitializer
	{
		return new \Bitrix\Tasks\V2\Infrastructure\Agent\ChatAvatarFeatureInitializer();
	}

	function UnInstallDB($arParams = array())
	{
		$this->errors = false;

		$dropTables = !array_key_exists('savedata', $arParams) || $arParams['savedata'] !== 'Y';

		if ($dropTables)
		{
			$this->uninstallUserFields();
		}

		// The cleanup below runs whatever happened to the tables: DoUninstall() deletes the files
		// without looking at the result, so bailing out here would leave the module registered,
		// its agents alive and its files gone.
		$migrationResult = $this->uninstallMigrations($dropTables);
		if (!$migrationResult->isSuccess())
		{
			$this->errors = $migrationResult->getErrorMessages();
		}

		if (CModule::IncludeModule("search"))
		{
			CSearch::DeleteIndex("tasks");
		}

		UnRegisterModule("tasks");

		// remove tasks from socnetlog table
		if (
			$dropTables
			&& IsModuleInstalled('socialnetwork')
			&& CModule::IncludeModule('socialnetwork')
		)
		{
			$socNetLogRes = CSocNetLog::GetList([], ['EVENT_ID' => 'tasks'], false, false, ['ID']);
			while ($log = $socNetLogRes->Fetch())
			{
				CSocNetLog::Delete($log['ID']);
			}
		}

		// Remove tasks from 'im' module
		if (IsModuleInstalled('im') && CModule::IncludeModule('im'))
		{
			if (method_exists('CIMNotify', 'DeleteByModule'))
			{
				CIMNotify::DeleteByModule('tasks');
			}
		}

		$this->removeOptions();

		return true;
	}

	public function uninstallUserFields(): void
	{
		$this->deleteFileFields('TASKS_TASK');
		$this->deleteFileFields('TASKS_TASK_TEMPLATE');

		$this->deleteChecklistFileFields('TASKS_TASK_CHECKLIST');
		$this->deleteChecklistFileFields('TASKS_TASK_TEMPLATE_CHECKLIST');

		$this->deleteMailFields('TASKS_TASK');

		$this->deleteScrumItemFileFields('TASKS_SCRUM_ITEM');
		$this->deleteScrumEpicFileFields('TASKS_SCRUM_EPIC');

		$this->deleteResultFields();
	}

	private function deleteResultFields()
	{
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID'  => 'TASKS_TASK_RESULT',
				'FIELD_NAME' => 'UF_RESULT_FILES',
			]
		);
		if ($userField = $userFieldRes->Fetch())
		{
			(new CUserTypeEntity())->delete($userField['ID']);
		}

		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID'  => 'TASKS_TASK_RESULT',
				'FIELD_NAME' => 'UF_RESULT_PREVIEW',
			]
		);
		if ($userField = $userFieldRes->Fetch())
		{
			(new CUserTypeEntity())->delete($userField['ID']);
		}
	}

	private function deleteFileFields(string $entityId): void
	{
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID'  => $entityId,
				'FIELD_NAME' => 'UF_TASK_WEBDAV_FILES',
			]
		);
		if ($userField = $userFieldRes->Fetch())
		{
			(new CUserTypeEntity())->delete($userField['ID']);
		}
	}

	private function deleteChecklistFileFields(string $entityId): void
	{
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID'  => $entityId,
				'FIELD_NAME' => 'UF_CHECKLIST_FILES',
			]
		);
		if ($userField = $userFieldRes->Fetch())
		{
			(new CUserTypeEntity())->delete($userField['ID']);
		}
	}

	private function deleteMailFields(string $entityId): void
	{
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID'  => $entityId,
				'FIELD_NAME' => 'UF_MAIL_MESSAGE',
			]
		);
		if ($userField = $userFieldRes->Fetch())
		{
			(new CUserTypeEntity())->delete($userField['ID']);
		}
	}

	private function deleteScrumItemFileFields(string $entityId): void
	{
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID'  => $entityId,
				'FIELD_NAME' => 'UF_SCRUM_ITEM_FILES',
			]
		);
		if ($userField = $userFieldRes->Fetch())
		{
			(new CUserTypeEntity())->delete($userField['ID']);
		}
	}

	private function deleteScrumEpicFileFields(string $entityId): void
	{
		$userFieldRes = CUserTypeEntity::getList(
			[],
			[
				'ENTITY_ID'  => $entityId,
				'FIELD_NAME' => 'UF_SCRUM_EPIC_FILES',
			]
		);
		if ($userField = $userFieldRes->Fetch())
		{
			(new CUserTypeEntity())->delete($userField['ID']);
		}
	}

	private function removeOptions(): void
	{
		$options = [
			'task_comment_allow_edit',
			'task_comment_allow_remove',
		];
		foreach ($options as $name)
		{
			Option::delete('tasks', ['name' => $name]);
		}
	}

	function InstallEvents()
	{
		global $DB;
		$sIn = "'TASK_REMINDER'";
		$rs = $DB->Query("SELECT count(*) C FROM b_event_type WHERE EVENT_NAME IN (".$sIn.") ");
		$ar = $rs->Fetch();
		if($ar["C"] <= 0)
		{
			include($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/events/set_events.php");
		}
		return true;
	}


	function UnInstallEvents()
	{
		global $DB;
		include_once($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/events/del_events.php");
		return true;
	}


	function InstallFiles($arParams = array())
	{
		CopyDirFiles(
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/admin",
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/admin",
			false
		);

		CopyDirFiles(
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/components",
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/components",
			true,
			true
		);

		CopyDirFiles(
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/activities",
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/activities",
			true,
			true
		);

		CopyDirFiles(
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/public/js",
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/js",
			true,
			true
		);

		CopyDirFiles(
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/js",
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/js",
			true,
			true
		);

		CopyDirFiles(
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/images",
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/images",
			true,
			true
		);

		CopyDirFiles(
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/public/tools",
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/tools",
			true,
			true
		);

		CopyDirFiles(
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/public/services",
			$_SERVER["DOCUMENT_ROOT"]."/bitrix/services",
			true,
			true
		);

		CUrlRewriter::Add(array(
			"CONDITION" => "#^/stssync/tasks/#",
			"RULE" => "",
			"ID" => "bitrix:stssync.server",
			"PATH" => "/bitrix/services/stssync/tasks/index.php",
		));

		return true;
	}


	function UnInstallFiles()
	{
		DeleteDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/tasks/install/admin/", $_SERVER["DOCUMENT_ROOT"]."/bitrix/admin");

		DeleteDirFilesEx("/bitrix/js/tasks/");//scripts
		return true;
	}

	function getModuleTasks()
	{
		return array(
			'tasks_task_template_read' => array(
				'BINDING' => 'task_template',
				'OPERATIONS' => array(
					'read',
				),
			),
			'tasks_task_template_full' => array(
				'BINDING' => 'task_template',
				'OPERATIONS' => array(
					'read',
					'update',
					'delete',
				),
			),
		);
	}

	public function DoInstall(): void
	{
		if (!CBXFeatures::IsFeatureEditable('Tasks'))
		{
			$this->setInstallError(Loc::getMessage('MAIN_FEATURE_ERROR_EDITABLE'));

			$this->showInstallStep(1);
		}

		$dependencyErrors = $this->checkInstallDependencies();
		if (!empty($dependencyErrors))
		{
			$this->setInstallError(Loc::getMessage('TASKS_MODULE_INSTALL_ERROR_DEPENDENCIES', [
				'#MODULES#' => implode(', ', $dependencyErrors),
			]));

			$this->showInstallStep(1);
		}

		if (!ModuleManager::isModuleInstalled("tasks"))
		{
			$this->InstallFiles();
			$this->InstallDB();
			$this->InstallEvents();

			$GLOBALS["errors"] = $this->errors;
			$this->showInstallStep(1);
		}
	}


	public function DoUninstall(): void
	{
		global $step;
		$step = (int)$step;

		if($step < 2)
		{
			$this->showUninstallUnstep(1);
		}
		elseif($step === 2)
		{
			$GLOBALS["CACHE_MANAGER"]->CleanAll();
			$this->UnInstallDB(array(
				"savedata" => $_REQUEST["savedata"],
			));
			$this->UnInstallFiles();
			$this->UnInstallEvents();
			$GLOBALS["errors"] = $this->errors;

			$this->showUninstallUnstep(2);
		}
	}

	private function showInstallStep(int $step): void
	{
		global $APPLICATION;

		$APPLICATION->IncludeAdminFile(
			Loc::getMessage('TASKS_INSTALL_TITLE'),
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/' . $this->MODULE_ID . "/install/step{$step}.php"
		);
	}

	private function showUninstallUnstep(int $unstep): void
	{
		global $APPLICATION;

		$APPLICATION->IncludeAdminFile(
			Loc::getMessage("TASKS_UNINSTALL_TITLE"),
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/' . $this->MODULE_ID . "/install/unstep{$unstep}.php"
		);
	}

	private function setInstallError(string $error): void
	{
		if (!is_array($this->errors))
		{
			$this->errors = [];
		}

		$this->errors[] = $error;
		$GLOBALS['errors'] = $this->errors;
	}

	private function checkInstallDependencies(): array
	{
		$errors = [];

		foreach (['im', 'socialnetwork', 'forum'] as $moduleId)
		{
			if (!ModuleManager::isModuleInstalled($moduleId))
			{
				$errors[] = $moduleId;
			}
		}

		return $errors;
	}
}
