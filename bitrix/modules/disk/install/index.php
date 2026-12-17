<?php
global $MESS;

use Bitrix\Disk\Configuration;
use Bitrix\Disk\Document\DocumentHandlersManager;
use Bitrix\Disk\Internal\EventHandlers\Audit\AuditEventHandler;
use Bitrix\Disk\Internal\Service\UnifiedLink\ShortPublicLinkRouting;
use Bitrix\Disk\Public\Event\Audit\AuditDomainEvent;
use Bitrix\Disk\Public\Event\DeletingCustomServerEvent;
use Bitrix\Main\Application;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Localization\Loc;

$PathInstall = str_replace("\\", "/", __FILE__);
$PathInstall = mb_substr($PathInstall, 0, mb_strlen($PathInstall) - mb_strlen("/index.php"));

\Bitrix\Main\Localization\Loc::loadMessages(__FILE__);

if(class_exists("disk")) return;

Class disk extends CModule
{
	var $MODULE_ID = "disk";
	var $MODULE_VERSION;
	var $MODULE_VERSION_DATE;
	var $MODULE_NAME;
	var $MODULE_DESCRIPTION;
	var $MODULE_CSS;
	var $MODULE_GROUP_RIGHTS = "Y";

	public function __construct()
	{
		$arModuleVersion = array();

		include(__DIR__.'/version.php');

		$this->MODULE_VERSION = $arModuleVersion["VERSION"];
		$this->MODULE_VERSION_DATE = $arModuleVersion["VERSION_DATE"];

		$this->MODULE_NAME = GetMessage("DISK_INSTALL_NAME");
		$this->MODULE_DESCRIPTION = GetMessage("DISK_INSTALL_DESCRIPTION");
	}

	function GetModuleTasks()
	{
		return array(
			'disk_access_read' => array(
				"LETTER" => "R",
				"BINDING" => "module",
				"OPERATIONS" => array(
					'disk_read',
				),
			),
			'disk_access_add' => array(
				"LETTER" => "T",
				"BINDING" => "module",
				"OPERATIONS" => array(
					'disk_read', 'disk_add',
				),
			),
			'disk_access_edit' => array(
				"LETTER" => "W",
				"BINDING" => "module",
				"OPERATIONS" => array(
					'disk_read', 'disk_add', 'disk_edit', 'disk_delete', 'disk_start_bp',
				),
			),
			'disk_access_sharing' => array(
				"LETTER" => "S",
				"BINDING" => "module",
				"OPERATIONS" => array(
					'disk_sharing',
				),
			),
			'disk_access_read_sharing' => array(
				"LETTER" => "U",
				"BINDING" => "module",
				"OPERATIONS" => array(
					'disk_read', 'disk_sharing',
				),
			),
			'disk_access_full' => array(
				"LETTER" => "X",
				"BINDING" => "module",
				"OPERATIONS" => array(
					'disk_read', 'disk_add', 'disk_edit', 'disk_settings', 'disk_delete', 'disk_destroy', 'disk_restore', 'disk_rights', 'disk_sharing', 'disk_start_bp', 'disk_create_wf',
				),
			),
		);
	}

	function InstallDB($install_wizard = true)
	{
		global $APPLICATION;

		$migrationResult = $this->installMigrations();
		if (!$migrationResult->isSuccess())
		{
			$APPLICATION->ThrowException(implode('', $migrationResult->getErrorMessages()));
			return false;
		}

		$this->InstallTasks();

		$isWebdavInstalled = isModuleInstalled('webdav');

		RegisterModule("disk");

		\Bitrix\Main\Loader::requireModule('disk');
		(new \Bitrix\Disk\Document\Vibeoffice\Webhook\SignaturePolicyRepository())->restoreBindingAfterInstall();

		static::InstallUserFields();

		if(!$isWebdavInstalled)
		{
			require_once($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/lib/configuration.php");
			\Bitrix\Main\Config\Option::set(
				'disk',
				'successfully_converted',
				'Y'
			);
			\Bitrix\Main\Config\Option::set(
				'disk',
				'disk_revision_api',
				Configuration::REVISION_API
			);
			/** @see \Bitrix\Disk\Search\Reindex\BaseObjectIndex::STATUS_STOP */
			/** @see \Bitrix\Disk\Search\Reindex\BaseObjectIndex::stopExecution(); */
			\Bitrix\Main\Config\Option::set(
				'disk',
				'needBaseObjectIndex',
				'N'
			);

			/** @see \Bitrix\Disk\Search\Reindex\HeadIndex::STATUS_FINISH */
			/** @see \Bitrix\Disk\Search\Reindex\HeadIndex::finishExecution(); */
			/** @see \Bitrix\Disk\Search\Reindex\HeadIndex::isReady(); */
			\Bitrix\Main\Config\Option::set(
				'disk',
				'needHeadIndexStepper',
				'F'
			);
		}
		else
		{
			\CAdminNotify::add(array(
				"MESSAGE" => Loc::getMessage("DISK_NOTIFY_MIGRATE_WEBDAV", array(
					"#LINK#" => "/bitrix/admin/disk_from_webdav_convertor.php?lang=".\Bitrix\Main\Application::getInstance()->getContext()->getLanguage(),
				)),
				"TAG" => "disk_migrate_from_webdav",
				"MODULE_ID" => "disk",
				"ENABLE_CLOSE" => "N",
			));
		}

		self::tryToEnableZipNginx();

		return true;
	}

	protected static function tryToEnableZipNginx()
	{
		if (
			\Bitrix\Main\Loader::includeModule('disk') &&
			!\Bitrix\Disk\ZipNginx\Configuration::isEnabled() &&
			\Bitrix\Disk\ZipNginx\Configuration::isModInstalled()
		)
		{
			\Bitrix\Disk\ZipNginx\Configuration::enable();
		}
	}

	public static function RegisterModuleDependencies($isAlreadyConverted = true)
	{
		if($isAlreadyConverted)
		{
			RegisterModuleDependences("main", "OnAfterUserAdd", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onAfterUserAdd");
			RegisterModuleDependences("main", "onUserDelete", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onUserDelete");
			RegisterModuleDependences("main", "OnAfterUserUpdate", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onAfterUserUpdate");
		}

		RegisterModuleDependences('main', 'OnUserTypeBuildList', 'disk', 'Bitrix\\Disk\\Uf\\FileUserType', 'GetUserTypeDescription');
		RegisterModuleDependences('main', 'OnUserTypeBuildList', 'disk', 'Bitrix\\Disk\\Uf\\VersionUserType', 'GetUserTypeDescription');

		if($isAlreadyConverted)
		{
			RegisterModuleDependences("search", "OnReindex", "disk", "\\Bitrix\\Disk\\Search\\IndexManager", "onSearchReindex");
			RegisterModuleDependences("search", "OnSearchGetURL", "disk", "\\Bitrix\\Disk\\Search\\IndexManager", "onSearchGetUrl");

			RegisterModuleDependences("socialnetwork", "OnSocNetFeaturesAdd", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onSocNetFeaturesAdd");
			RegisterModuleDependences("socialnetwork", "OnSocNetFeaturesUpdate", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onSocNetFeaturesUpdate");
			RegisterModuleDependences("socialnetwork", "OnSocNetUserToGroupAdd", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onSocNetUserToGroupAdd");
			RegisterModuleDependences("socialnetwork", "OnSocNetUserToGroupUpdate", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onSocNetUserToGroupUpdate");
			RegisterModuleDependences("socialnetwork", "OnSocNetUserToGroupDelete", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onSocNetUserToGroupDelete");
			RegisterModuleDependences("socialnetwork", "OnBeforeSocNetGroupDelete", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onBeforeSocNetGroupDelete");
			RegisterModuleDependences("socialnetwork", "OnSocNetGroupDelete", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onSocNetGroupDelete");
			RegisterModuleDependences("socialnetwork", "OnSocNetGroupAdd", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onSocNetGroupAdd");
			RegisterModuleDependences("socialnetwork", "OnSocNetGroupUpdate", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onSocNetGroupUpdate");
			RegisterModuleDependences('socialnetwork', "OnAfterFetchDiskUfEntity", "disk", "\\Bitrix\\Disk\\SocialnetworkHandlers", "onAfterFetchDiskUfEntity");
			RegisterModuleDependences("im", "OnBeforeConfirmNotify", "disk", "\\Bitrix\\Disk\\Sharing", "OnBeforeConfirmNotify");
			RegisterModuleDependences("im", "OnGetNotifySchema", "disk", "\\Bitrix\\Disk\\Integration\\NotifySchema", "onGetNotifySchema");

			RegisterModuleDependences("rest", "OnRestServiceBuildDescription", "disk", "\\Bitrix\\Disk\\Rest\\RestManager", "onRestServiceBuildDescription");
			RegisterModuleDependences("rest", "onRestGetModule", "disk", "\\Bitrix\\Disk\\Rest\\RestManager", "onRestGetModule");
			RegisterModuleDependences("rest", "OnRestAppDelete", "disk", "\\Bitrix\\Disk\\Rest\\RestManager", "onRestAppDelete");
		}

		RegisterModuleDependences("iblock", "OnBeforeIBlockDelete", "disk", "disk", "OnBeforeIBlockDelete");
		RegisterModuleDependences("perfmon", "OnGetTableSchema", "disk", "disk", "OnGetTableSchema");
		RegisterModuleDependences("main", "OnAfterRegisterModule", "main", "disk", "installUserFields", 100, "/modules/disk/install/index.php"); // check UF

		RegisterModuleDependences("iblock", "OnIBlockPropertyBuildList", "disk", "\\Bitrix\\Disk\\Integration\\FileDiskProperty", "GetUserTypeDescription");

		RegisterModuleDependences('disk', 'onAfterDeleteStorage', 'disk', "\\Bitrix\\Disk\\Integration\\Volume", 'onStorageDelete');
		RegisterModuleDependences('main', 'onUserDelete', 'disk', "\\Bitrix\\Disk\\Integration\\Volume", 'onUserDelete');

		$eventManager = \Bitrix\Main\EventManager::getInstance();
		$eventManager->registerEventHandler(
			'visualeditor',
			'onRegisterEditorAdapters',
			'disk',
			\Bitrix\Disk\Internal\Integration\VisualEditor\RegisterHtmlFileAdapter::class,
			'handle',
		);
		$eventManager->registerEventHandler("main", "onFileTransformationComplete", "disk", "\\Bitrix\\Disk\\Integration\\TransformerManager", "resetCacheInUfAfterTransformation");
		$eventManager->registerEventHandler('disk', 'OnRetrievingUserRights', 'disk', "\\Bitrix\\Disk\\Integration\\Collab\\CollabHandlers", 'onRetrievingUserRights');
		$eventManager->registerEventHandler('disk', 'OnPreloadUserRights', 'disk', "\\Bitrix\\Disk\\Integration\\Collab\\CollabHandlers", 'onPreloadUserRights');
		$eventManager->registerEventHandler('main', 'onPreviewRendererBuildList', 'disk', DocumentHandlersManager::class, 'additionalPreviewManagersList');
		/** @see \Bitrix\Disk\Document\OnlyOffice\RestrictionManager::SAVE_SESSION_EVENT */
		$eventManager->registerEventHandler('disk', 'OnSaveSessionInRestrictionLog', 'disk', '\\Bitrix\\Disk\\Document\\OnlyOffice\\Handlers\\AvailableDocumentSessionCountNotifier', 'handleSessionCountChanges');
		/** @see \Bitrix\Disk\Document\OnlyOffice\RestrictionManager::DELETE_SESSION_EVENT */
		$eventManager->registerEventHandler('disk', 'OnDeleteSessionsFromRestrictionLog', 'disk', '\\Bitrix\\Disk\\Document\\OnlyOffice\\Handlers\\AvailableDocumentSessionCountNotifier', 'handleSessionCountChanges');
		$eventManager->registerEventHandler('baas', 'onServiceBalanceChanged', 'disk', '\\Bitrix\\Disk\\Document\\OnlyOffice\\Handlers\\AvailableDocumentSessionCountNotifier', 'handleBalanceChanges');

		$eventManager->registerEventHandler(
			fromModuleId: 'bizproc',
			eventType: 'onGetDocumentType',
			toModuleId: 'disk',
			toClass: \Bitrix\Disk\Internal\Integration\Bizproc\EventHandlers\OnGetDocumentType\GetDocumentTypes::class,
			toMethod: 'onGetDocumentType',
		);

		$eventManager->registerEventHandler(
			fromModuleId: 'main',
			eventType: 'OnAfterUserLogout',
			toModuleId: 'disk',
			toClass: \Bitrix\Disk\Internal\Integration\Main\EventHandlers\OnAfterUserLogoutEventHandler::class,
			toMethod: 'handle',
		);

		$eventManager->registerEventHandler(
			fromModuleId: 'disk',
			/** @see DeletingCustomServerEvent::EVENT_NAME */
			eventType: 'deletingCustomServer',
			toModuleId: 'disk',
			toClass: '\\Bitrix\\Disk\\Internal\\EventHandlers\\RestrictDeleteCustomServerHandler',
			toMethod: 'handle',
		);

		$eventManager->registerEventHandler(
			fromModuleId: 'disk',
			/** @see AuditDomainEvent::EVENT_NAME */
			eventType: 'onAuditDomainEvent',
			toModuleId: 'disk',
			toClass: AuditEventHandler::class,
			toMethod: 'handle',
		);
	}

	function UnInstallDB($arParams = Array())
	{
		global $APPLICATION;
		if(CModule::IncludeModule("search"))
		{

			CSearch::deleteIndex("disk");
		}


		$dropTables = array_key_exists("savedata", $arParams) && $arParams["savedata"] != "Y";
		if ($dropTables)
		{
			static::UnInstallUserFields();
		}

		$migrationResult = $this->uninstallMigrations($dropTables);
		if (!$migrationResult->isSuccess())
		{
			$APPLICATION->ThrowException(implode('', $migrationResult->getErrorMessages()));
			return false;
		}

		$pool = Application::getInstance()->getConnectionPool();
		$pool->useMasterOnly(true);
		try
		{
			$connection = Application::getConnection();
			$connection->startTransaction();
			try
			{
				$bindingOption = 'disk_vibeoffice_webhook_binding';
				$binding = $dropTables ? false : $connection->query(
					"SELECT VALUE FROM b_option WHERE MODULE_ID = 'disk' AND NAME = '{$bindingOption}' FOR UPDATE",
				)->fetch();
				$initialNamespace = $dropTables ? null
					: Option::getRealValue('disk', 'disk_vibeoffice_initial_namespace', '');
				COption::removeOption('disk');
				if ($binding)
				{
					Option::set('disk', $bindingOption, $binding['VALUE']);
				}
				if ($initialNamespace !== null)
				{
					Option::set('disk', 'disk_vibeoffice_initial_namespace', $initialNamespace);
				}
				$connection->commitTransaction();
			}
			catch (Throwable $error)
			{
				$connection->rollbackTransaction();
				throw $error;
			}
		}
		finally
		{
			$pool->useMasterOnly(false);
			Application::getInstance()->getManagedCache()->clean('b_option:disk', 'b_option');
		}

		UnRegisterModule("disk");

		return true;
	}

	function InstallEvents()
	{
		\Bitrix\Main\EventManager::getInstance()->registerEventHandler(
			fromModuleId: 'disk',
			/** @see AuditDomainEvent::EVENT_NAME */
			eventType: 'onAuditDomainEvent',
			toModuleId: 'disk',
			toClass: AuditEventHandler::class,
			toMethod: 'handle',
		);

		return true;
	}

	function UnInstallEvents()
	{
		return true;
	}

	function InstallFiles()
	{
		global $APPLICATION;

		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/admin", $_SERVER["DOCUMENT_ROOT"]."/bitrix/admin", true);
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/components", $_SERVER["DOCUMENT_ROOT"]."/bitrix/components", true, true);
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/js", $_SERVER["DOCUMENT_ROOT"]."/bitrix/js", true, true);
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/disk/install/tools/', $_SERVER['DOCUMENT_ROOT'].'/bitrix/tools', true, true);
		CopyDirFiles($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/disk/install/services/', $_SERVER['DOCUMENT_ROOT'].'/bitrix/services', true, true);

		require_once dirname(__DIR__) . '/lib/Internal/Service/UnifiedLink/ShortPublicLinkRouting.php';
		$routingErrors = [];
		$sites = \Bitrix\Main\SiteTable::getList([
			'select' => ['LID'],
			'filter' => ['=ACTIVE' => 'Y'],
			'order' => ['LID' => 'ASC'],
		]);
		while ($site = $sites->fetch())
		{
			try
			{
				ShortPublicLinkRouting::installForSite($site['LID']);
			}
			catch (\Throwable $exception)
			{
				$routingErrors[] = "[{$site['LID']}] " . $exception->getMessage();
			}
		}
		if ($routingErrors)
		{
			$APPLICATION->ThrowException(implode('<br>', array_map('htmlspecialcharsbx', $routingErrors)));

			return false;
		}

		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/images", $_SERVER["DOCUMENT_ROOT"]."/bitrix/images", true, true);
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/public/docs", $_SERVER["DOCUMENT_ROOT"]."/docs", true, true);
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/public/templates", $_SERVER["DOCUMENT_ROOT"]."/bitrix/templates", true, true);
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/webdav", $_SERVER["DOCUMENT_ROOT"]."/bitrix/webdav", true, true);
		CopyDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/activities", $_SERVER["DOCUMENT_ROOT"]."/bitrix/activities", true, true);
		$this->InstallRoutes();

		$currentSiteId = defined('SITE_ID') ? (string)SITE_ID : null;
		ShortPublicLinkRouting::invalidateRulesCache($currentSiteId);
		CUrlRewriter::add(
				array(
					"CONDITION" => "#^/docs/pub/(?<hash>[0-9a-f]{32})/(?<action>[0-9a-zA-Z]+)/\?#",
					"RULE" => "hash=$1&action=$2&",
					"ID" => "bitrix:disk.external.link",
					"PATH" => "/docs/pub/index.php"
				)
		);
		ShortPublicLinkRouting::invalidateRulesCache($currentSiteId);

		CUrlRewriter::add(
			array(
				"CONDITION" => "#^/disk/(?<action>[0-9a-zA-Z]+)/(?<fileId>[0-9]+)/\?#",
				"RULE" => "action=$1&fileId=$2&",
				"ID" => "bitrix:disk.services",
				"PATH" => "/bitrix/services/disk/index.php",
			)
		);
		ShortPublicLinkRouting::invalidateRulesCache($currentSiteId);

		$APPLICATION->SetFileAccessPermission('/bitrix/tools/disk/', array('*' => 'R'));
		$APPLICATION->SetFileAccessPermission('/bitrix/services/disk/', array('*' => 'R'));
		$APPLICATION->SetFileAccessPermission('/docs/pub/', array('*' => 'R'));
		$APPLICATION->SetFileAccessPermission('/bitrix/admin/disk_bizproc_activity_settings.php', array('2' => 'R'));
		$APPLICATION->SetFileAccessPermission('/bitrix/admin/disk_bizproc_selector.php', array('2' => 'R'));
		$APPLICATION->SetFileAccessPermission('/bitrix/admin/disk_bizproc_wf_settings.php', array('2' => 'R'));

		\Bitrix\Main\UrlPreview\Router::setRouteHandler(
			'/disk/#action#/#fileId#/',
			'disk',
			'\Bitrix\Disk\Ui\Preview\File',
			array(
				'action' => '$action',
				'fileId' => '$fileId',
			)
		);

		\Bitrix\Main\UrlPreview\Router::setRouteHandler(
				'/docs/pub/#hash#/#action#/',
				'disk',
				'\Bitrix\Disk\Ui\Preview\ExternalLink',
				array(
						'action' => '$action',
						'hash' => '$hash',
				)
		);

		self::tryToEnableZipNginx();

		return true;
	}
	public function InstallRoutes(): void
	{
		CopyDirFiles(
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/disk/install/routes/flipchart-annotations.php',
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/routes/flipchart-annotations.php',
			true,
		);
		$this->registerRouteFile('flipchart-annotations.php');
		CopyDirFiles(
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/disk/install/routes/flipchart-comments.php',
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/routes/flipchart-comments.php',
			true,
		);
		$this->registerRouteFile('flipchart-comments.php');
	}

	function UnInstallFiles()
	{
		global $APPLICATION;

		require_once dirname(__DIR__) . '/lib/Internal/Service/UnifiedLink/ShortPublicLinkRouting.php';
		$routingErrors = [];
		$sites = \Bitrix\Main\SiteTable::getList(['select' => ['LID'], 'order' => ['LID' => 'ASC']]);
		while ($site = $sites->fetch())
		{
			try
			{
				ShortPublicLinkRouting::uninstallForSite($site['LID']);
			}
			catch (\Throwable $exception)
			{
				$routingErrors[] = "[{$site['LID']}] " . $exception->getMessage();
			}
		}
		DeleteDirFiles($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/admin", $_SERVER["DOCUMENT_ROOT"]."/bitrix/admin");
		DeleteDirFilesEx("/bitrix/js/disk/");
		DeleteDirFilesEx("/bitrix/tools/disk/");
		DeleteDirFilesEx("/bitrix/services/disk/");
		DeleteDirFilesEx('/bitrix/routes/flipchart-annotations.php');
		$this->unregisterRouteFile('flipchart-annotations.php');
		DeleteDirFilesEx('/bitrix/routes/flipchart-comments.php');
		$this->unregisterRouteFile('flipchart-comments.php');

		$APPLICATION->SetFileAccessPermission('/bitrix/tools/disk/', array('*' => 'D'));
		$APPLICATION->SetFileAccessPermission('/bitrix/services/disk/', array('*' => 'D'));

		if ($routingErrors)
		{
			$details = implode('<br>', array_map('htmlspecialcharsbx', $routingErrors));
			if ($previousException = $APPLICATION->GetException())
			{
				$details = $previousException->GetString() . '<br>' . $details;
			}
			$APPLICATION->ThrowException($details);

			return false;
		}

		return true;
	}

	private function registerRouteFile(string $routeFile): void
	{
		if (!method_exists(\Bitrix\Main\Config\Configuration::class, 'getInstanceByPath'))
		{
			return;
		}

		$routesConfig = \Bitrix\Main\Config\Configuration::getInstanceByPath(
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/routes/.settings.php',
		);
		$config = $routesConfig->get('routing')['config'] ?? [];
		if (!in_array($routeFile, $config, true))
		{
			$config[] = $routeFile;
			$routesConfig->add('routing', ['config' => $config]);
			$routesConfig->saveConfiguration();
		}
	}

	private function unregisterRouteFile(string $routeFile): void
	{
		if (!method_exists(\Bitrix\Main\Config\Configuration::class, 'getInstanceByPath'))
		{
			return;
		}

		$routesConfig = \Bitrix\Main\Config\Configuration::getInstanceByPath(
			$_SERVER['DOCUMENT_ROOT'] . '/bitrix/routes/.settings.php',
		);
		$config = $routesConfig->get('routing')['config'] ?? [];
		$filtered = array_values(array_filter(
			$config,
			static fn($file) => $file !== $routeFile,
		));
		if ($filtered !== $config)
		{
			$routesConfig->add('routing', ['config' => $filtered]);
			$routesConfig->saveConfiguration();
		}
	}

	public static function InstallUserFields($moduleId = "all")
	{}

	public static function UnInstallUserFields()
	{
		$ent = new CUserTypeEntity;
		foreach(array("disk_file", "disk_version") as $type)
		{
			$rsData = CUserTypeEntity::GetList(array("ID" => "ASC"), array("USER_TYPE_ID" => $type));
			if ($rsData && ($arRes = $rsData->Fetch()))
			{
				do {
					$ent->Delete($arRes['ID']);
				} while ($arRes = $rsData->Fetch());
			}
		}
	}

	function DoInstall()
	{
		global $APPLICATION, $step;

		if ($this->InstallFiles())
		{
			$this->InstallDB();
			$this->InstallEvents();
		}

		$APPLICATION->IncludeAdminFile(GetMessage("DISK_INSTALL_TITLE"), $_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/step1.php");
	}

	function DoUninstall()
	{
		global $APPLICATION, $step;

		$this->errors = array();

		$step = intval($step);
		if($step<2)
		{
			if (isModuleInstalled('webdav') && Option::get('disk', 'process_converted', false) === 'Y')
			{
				$this->errors[] = GetMessage("DISK_UNINSTALL_ERROR_MIGRATE_PROCESS");
			}

			$GLOBALS["disk_installer_errors"] = $this->errors;
			$APPLICATION->IncludeAdminFile(GetMessage("DISK_UNINSTALL_TITLE"), $_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/unstep1.php");
		}
		elseif($step==2)
		{
			$this->UnInstallDB(array(
				"savedata" => $_REQUEST["savedata"],
			));
			$this->UnInstallFiles();

			$this->UnInstallEvents();

			$GLOBALS["disk_installer_errors"] = $this->errors;
			$APPLICATION->IncludeAdminFile(GetMessage("DISK_UNINSTALL_TITLE"), $_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/disk/install/unstep2.php");
		}
	}

	public static function OnGetTableSchema()
	{
		return array(
			"disk" => array(
				'b_disk_object' => array(
					'ID' => array(
						'b_disk_attached_object' => 'OBJECT_ID',
						'b_disk_deleted_log' => 'OBJECT_ID',
						'b_disk_deleted_log_v2' => 'OBJECT_ID',
						'b_disk_edit_session' => 'OBJECT_ID',
						'b_disk_object' => 'REAL_OBJECT_ID',
						'b_disk_object^' => 'PARENT_ID',
						'b_disk_object_path' => 'OBJECT_ID',
						'b_disk_object_path^' => 'PARENT_ID',
						'b_disk_right' => 'OBJECT_ID',
						'b_disk_sharing' => 'LINK_OBJECT_ID',
						'b_disk_sharing^' => 'REAL_OBJECT_ID',
						'b_disk_simple_right' => 'OBJECT_ID',
						'b_disk_storage' => 'ROOT_OBJECT_ID',
						'b_disk_version' => 'OBJECT_ID',
						'b_disk_external_link' => 'OBJECT_ID',
						'b_disk_cloud_import' => 'OBJECT_ID',
						'b_disk_object_lock' => 'OBJECT_ID',
						'b_disk_onlyoffice_document_session' => 'OBJECT_ID',
						'b_disk_onlyoffice_document_info' => 'OBJECT_ID',
						'b_disk_tracked_object' => 'OBJECT_ID',
						'b_disk_tracked_object^' => 'REAL_OBJECT_ID',
						'b_disk_recently_used' => 'OBJECT_ID',
					),
				),
				'b_disk_sharing' => array(
					'ID' => array(
						'b_disk_sharing' => 'PARENT_ID',
					)
				),
				'b_disk_attached_object' => array(
					'ID' => array(
						'b_disk_tracked_object' => 'ATTACHED_OBJECT_ID',
					)
				),
				'b_disk_storage' => array(
					'ID' => array(
						'b_disk_object' => 'STORAGE_ID',
						'b_disk_sharing' => 'REAL_STORAGE_ID',
						'b_disk_sharing^' => 'LINK_STORAGE_ID',
						'b_disk_deleted_log' => 'STORAGE_ID',
						'b_disk_deleted_log_v2' => 'STORAGE_ID',
					)
				),
				'b_disk_version' => array(
					'ID' => array(
						'b_disk_attached_object' => 'VERSION_ID',
						'b_disk_external_link' => 'VERSION_ID',
						'b_disk_edit_session' => 'VERSION_ID',
						'b_disk_cloud_import' => 'VERSION_ID',
						'b_disk_onlyoffice_document_session' => 'VERSION_ID',
						'b_disk_onlyoffice_document_info' => 'VERSION_ID',
					)
				),
				'b_disk_tmp_file' => array(
					'ID' => array(
						'b_disk_cloud_import' => 'TMP_FILE_ID',
					)
				),
				'b_disk_onlyoffice_document_info' => array(
					'EXTERNAL_HASH' => array(
						'b_disk_onlyoffice_document_session' => 'EXTERNAL_HASH',
					)
				),
			),
			"main" => array(
				"b_file" => array(
					"ID" => array(
						"b_disk_object" => "FILE_ID",
						"b_disk_version" => "FILE_ID",
					)
				),
				"b_user" => array(
					"ID" => array(
						'b_disk_object' => 'CREATED_BY',
						'b_disk_object^' => 'UPDATED_BY',
						'b_disk_object^^' => 'DELETED_BY',
						'b_disk_version' => 'CREATED_BY',
						'b_disk_version^' => 'OBJECT_CREATED_BY',
						'b_disk_version^^' => 'OBJECT_UPDATED_BY',
						'b_disk_attached_object' => 'CREATED_BY',
						'b_disk_external_link' => 'CREATED_BY',
						'b_disk_sharing' => 'CREATED_BY',
						'b_disk_edit_session' => 'USER_ID',
						'b_disk_edit_session^' => 'OWNER_ID',
						'b_disk_deleted_log' => 'USER_ID',
						'b_disk_deleted_log_v2' => 'USER_ID',
						'b_disk_cloud_import' => 'USER_ID',
						'b_disk_tracked_object' => 'USER_ID',
						'b_disk_object_lock' => 'CREATED_BY',
						'b_disk_onlyoffice_document_session' => 'USER_ID',
						'b_disk_onlyoffice_document_session^' => 'OWNER_ID',
						'b_disk_onlyoffice_document_info' => 'OWNER_ID',
						'b_disk_recently_used' => 'USER_ID',
					)
				),
				"b_task" => array(
					"ID" => array(
						"b_disk_right" => "TASK_ID",
					)
				),
				"b_iblock_element" => array(
					"ID" => array(
						"b_disk_object" => "WEBDAV_ELEMENT_ID",
					)
				),
				"b_iblock_section" => array(
					"ID" => array(
						"b_disk_object" => "WEBDAV_SECTION_ID",
					)
				),
				"b_iblock" => array(
					"ID" => array(
						"b_disk_object" => "WEBDAV_IBLOCK_ID",
					)
				),
			),
		);
	}

	public static function OnBeforeIBlockDelete($id)
	{
		$id = (int)$id;
		$query = CIBlock::GetList(array('ID' => 'ASC'), array('TYPE' => 'library', 'ID' => $id));
		if(!$query)
		{
			return;
		}

		$iblock = $query->fetch();
		if(!$iblock)
		{
			return;
		}
		if(Configuration::isSuccessfullyConverted())
		{
			return false;
		}

		return;
	}

}
?>
