<?
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\BIConnector;
use Bitrix\Catalog\Access\AccessController;
use Bitrix\Catalog\Access\ActionDictionary;
use Bitrix\ContactCenter\Public\Access\SectionAccess;
use Bitrix\ContactCenter\Public\Features\NewContactCenter;
use Bitrix\ContactCenter\Public\Navigation\SectionMenuFacade;
use Bitrix\Intranet\Binding\Marketplace;
use Bitrix\Intranet\Integration\Socialnetwork\Collab\CollabProviderData;
use Bitrix\Intranet\Internal\Integration\Ui\CopilotService;
use Bitrix\Intranet\Site\Sections\AutomationSection;
use \Bitrix\Landing\Rights;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Intranet\Settings\Tools\ToolsManager;
use Bitrix\Main\Web\Uri;
use Bitrix\StaffTrack\Public\Provider\Delivery\DeliveriesMenuItemProvider;
use Bitrix\Tasks\Util\Restriction\Bitrix24Restriction\Limit\ProjectLimit;

IncludeModuleLangFile($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/intranet/public_bitrix24/.superleft.menu_ext.php");
CModule::IncludeModule("intranet");

if (!function_exists("getLeftMenuItemLink"))
{
	function getLeftMenuItemLink($sectionId, $defaultLink = "")
	{
		$settings = CUserOptions::GetOption("UI", $sectionId);
		return
			is_array($settings) && isset($settings["firstPageLink"]) && mb_strlen($settings["firstPageLink"]) ?
				$settings["firstPageLink"] :
				$defaultLink;
	}
}

$userId = $GLOBALS["USER"]->GetID();

if (defined("BX_COMP_MANAGED_CACHE"))
{
	global $CACHE_MANAGER;
	$CACHE_MANAGER->registerTag("bitrix24_left_menu");
	$CACHE_MANAGER->registerTag("crm_change_role");
	$CACHE_MANAGER->registerTag("USER_NAME_".$userId);
}

$isNewLiveFeedCounterAvailable = (
	Loader::includeModule('socialnetwork')
	&& \Bitrix\Socialnetwork\Space\Service::isAvailable(true)
);

$isNewProjectsOn = (
	class_exists(\Bitrix\Socialnetwork\V2\Feature::class)
	&& \Bitrix\Socialnetwork\V2\Feature::isNewProjectsOn()
);

$tasksLinkParams = [
	"real_link" => getLeftMenuItemLink(
		"tasks_panel_menu",
		"/company/personal/user/".$userId."/tasks/?ta_sec=left_menu"
	),
	"name" => "tasks",
	"counter_id" => "tasks_total",
	"menu_item_id" => "menu_tasks",
	"sub_link" => SITE_DIR."company/personal/user/".$userId."/tasks/task/edit/0/?ta_sec=tasks&ta_el=left_menu&miniform=true"
	,
	"top_menu_id" => "tasks_panel_menu",
];

$arMenu = [
	[
		GetMessage("MENU_LIVE_FEED3"),
		"/stream/",
		[],
		[
			"name" => "live_feed",
			"counter_id" => $isNewLiveFeedCounterAvailable ? 'sonet_total' : 'live-feed',
			"menu_item_id" => "menu_live_feed",
		],
		""
	],
	[
		$isNewProjectsOn ? GetMessage("MENU_TASKS_NEW") : GetMessage("MENU_TASKS"),
		"/tasks/menu/",
		[],
		$tasksLinkParams,
		""
	]
];

if (
	Loader::includeModule('catalog')
	&& AccessController::getCurrent()->check(ActionDictionary::ACTION_CATALOG_READ)
	&& AccessController::getCurrent()->check(ActionDictionary::ACTION_INVENTORY_MANAGEMENT_ACCESS)
)
{
	$arMenu[] = array(
		GetMessage("MENU_STORE_ACCOUNTING_SECTION"),
		'/shop/documents/inventory/',
		[
			'/shop/documents/',
			'/shop/documents-catalog/',
			'/shop/documents-stores/',
		],
		['menu_item_id' => 'menu_crm_store'],
		''
	);
}

$calendarPath = "/company/personal/user/" . $userId . "/calendar/";
$arMenu[] = array(
	GetMessage("MENU_CALENDAR"),
	$calendarPath,
	array(
		"/calendar/",
	),
	array(
		"real_link" => null,
		"menu_item_id" => "menu_calendar",
		"sub_link" => SITE_DIR."company/personal/user/".$userId."/calendar/?EVENT_ID=NEW",
		"counter_id" => "calendar",
		"top_menu_id" => "top_menu_id_calendar",
	),
	""
);

$diskEnabled = \Bitrix\Main\Config\Option::get('disk', 'successfully_converted', false);
$diskPath =
	$diskEnabled === "Y" ?
		"/company/personal/user/".$userId."/disk/path/" :
		"/company/personal/user/".$userId."/files/lib/"
;

$arMenu[] = array(
	GetMessage("MENU_DISK_SECTION_MSGVER_1"),
	$diskPath,
	array(
		"/docs/",
		"/company/personal/user/".$userId."/disk/volume/",
		"/company/personal/user/".$userId."/disk/"
	),
	array(
		"real_link" => null,
		"menu_item_id" => "menu_files",
		"top_menu_id" => "top_menu_id_docs",
	),
	""
);
if ($diskEnabled === "Y" && \Bitrix\Main\Config\Option::get('disk', 'documents_enabled', 'N') === 'Y')
{
	$arMenu[] = array(
		GetMessage("MENU_DISK_DOCUMENTS_MSGVER_1"),
		"/company/personal/user/".$userId."/disk/documents/?st[tool]=docs&st[category]=docs&st[event]=open_section&st[c_section]=left_menu",
		[],
		array(
			"menu_item_id" => "menu_documents",
		),
		""
	);
}
if ($diskEnabled === "Y" && \Bitrix\Main\Config\Option::get('disk', 'boards_enabled', 'N') === 'Y')
{
	$arMenu[] = array(
		GetMessage("MENU_DISK_FLIPCHARTS"),
		'/company/personal/user/' . $userId . '/disk/boards/?c_section=left_menu',
		[],
		array(
			"menu_item_id" => "menu_boards",
			"sub_link_onclick" => "var t = window.open('', '_blank'); BX.Runtime.loadExtension('disk.board-create').then(function(exports){ exports.createBoard({ newTab: t, analyticsElement: 'left_menu' }); }).catch(function(){ if (t) { t.close(); } });",
		),
		""
	);
}

if (\Bitrix\Intranet\Integration\Crm::getInstance()->canReadSomeItemsInCrm())
{
	$counterId = CCrmSaleHelper::isWithOrdersMode() ? 'crm_all' : 'crm_all_no_orders';
	$arMenu[] = array(
		GetMessage("MENU_CRM"),
		"/crm/menu/",
		[
			"/crm/",
			\Bitrix\Main\ModuleManager::isModuleInstalled('bitrix24') ? '/contact_center/' : SITE_DIR . 'services/contact_center/',
		],
		[
			"real_link" => \Bitrix\Crm\Settings\EntityViewSettings::getDefaultPageUrl(),
			"counter_id" => $counterId,
			"menu_item_id" => "menu_crm_favorite",
			"top_menu_id" => "crm_control_panel_menu",
		],
		""
	);
}
else
{
	// A contactcenter without the section access is older than the new section and counts as off
	$isNewContactCenter =
		Loader::includeModule('contactcenter')
		&& class_exists(SectionAccess::class)
		&& Feature::isEnabled(NewContactCenter::class)
	;

	if (!$isNewContactCenter)
	{
		$arMenu[] = [
			Loc::getMessage('MENU_CONTACT_CENTER'),
			'/contact_center/',
			[],
			[
				'real_link' => getLeftMenuItemLink(
					'top_menu_id_contact_center',
					'/contact_center/'
				),
				'menu_item_id' => 'menu_contact_center',
				'top_menu_id' => 'top_menu_id_contact_center',
			],
			'',
		];
	}
	elseif (SectionAccess::forUser((int)$userId)->canEnter())
	{
		// The same item leads to the new section, so the place the user gave it in the menu stays
		$contactCenterLink = (string)(new SectionMenuFacade())->getUrl(SectionMenuFacade::SHOWCASE);

		$arMenu[] = [
			Loc::getMessage('MENU_CONTACT_CENTER'),
			$contactCenterLink,
			[],
			[
				'real_link' => $contactCenterLink,
				'menu_item_id' => 'menu_contact_center',
				'counter_id' => 'contactcenter_problems',
			],
			'',
		];
	}
}

if (
	Loader::includeModule('stafftrack')
	&& class_exists(DeliveriesMenuItemProvider::class)
)
{
	$deliveriesMenuItem = (new DeliveriesMenuItemProvider())->getMenuItem((int)$userId);
	if (!empty($deliveriesMenuItem))
	{
		$arMenu[] = $deliveriesMenuItem;
	}
}

if (Loader::includeModule('booking'))
{
	$counterId = (\Bitrix\Booking\Service\BookingFeature::isFeatureEnabled() ? 'booking_total' : '');

	$arMenu[] = [
		GetMessage("MENU_BOOKING"),
		"/booking/",
		[],
		[
			"real_link" => getLeftMenuItemLink(
				"top_menu_id_booking",
				"/booking/"
			),
			"counter_id" => $counterId,
			"menu_item_id" => "menu_booking",
			"top_menu_id" => "top_menu_id_booking",
		],
		""
	];
}

if (ToolsManager::getInstance()->checkAvailabilityByMenuId('menu_shop'))
{
	$landingAvailable = Loader::includeModule('landing') && Rights::hasAdditionalRight(Rights::ADDITIONAL_RIGHTS['menu24']);

	if (Loader::includeModule('crm') && CCrmSaleHelper::isShopAccess())
	{
		$arMenu[] = [
			GetMessage('MENU_SITES_AND_STORES'),
			'/shop/menu/',
			[
				'/shop/',
				'/sites/'
			],
			[
				'real_link' => getLeftMenuItemLink(
					'store',
					$landingAvailable ? '/sites/' : '/shop/orders/menu/'
				),
				'menu_item_id' => 'menu_shop',
				'top_menu_id' => 'store',
				'counter_id' => CCrmSaleHelper::isWithOrdersMode() ? 'shop_all' : '',
			],
			''
		];
	}
	elseif ($landingAvailable)
	{
		$arMenu[] = [
			Loc::getMessage('MENU_SITES'),
			'/sites/',
			[],
			[
				'menu_item_id' => 'menu_sites',
			],
			''
		];
	}
}

if (
	Loader::includeModule('biconnector')
	&& ToolsManager::getInstance()->checkAvailabilityByMenuId('menu_bi_constructor')
	&& BIConnector\Access\AccessController::getCurrent()->check(BIConnector\Access\ActionDictionary::ACTION_BIC_ACCESS)
)
{
	$arMenu[] = [
		Loc::getMessage('MENU_BI_CONSTRUCTOR'),
		'/bi/menu/',
		[],
		[
			'real_link' => getLeftMenuItemLink(
				'menu_bi_constructor',
				'/bi/dashboard'
			),
			'menu_item_id' => 'menu_bi_constructor',
			'top_menu_id' => 'top_menu_bi_constructor',
		],
		'',
	];
}

$canReadNoteBase =
	Loader::includeModule('note')
	&& class_exists('\Bitrix\Note\Public\Service\AccessService')
	&& \Bitrix\Note\Public\Service\AccessService::canAccess()
;

if (
	$canReadNoteBase
	&& ToolsManager::getInstance()->checkAvailabilityByMenuId('menu_note_base')
)
{
	$arMenu[] = [
		Loc::getMessage('MENU_NOTE_BASE'),
		'/note/',
		[],
		[
			'real_link' => getLeftMenuItemLink(
				'menu_note_base',
				'/note/'
			),
			'menu_item_id' => 'menu_note_base',
			'top_menu_id' => 'top_menu_note_base',
		],
		'',
	];
}

if (CModule::IncludeModule("sender") && \Bitrix\Sender\Security\User::current()->hasAccess())
{
	$arMenu[] = array(
		GetMessage("MENU_MARKETING"),
		"/marketing/",
		array(),
		array(
			"real_link" => getLeftMenuItemLink(
				"top_menu_id_marketing",
				"/marketing/"
			),
			"menu_item_id" => "menu_marketing",
			'top_menu_id' => 'top_menu_id_marketing',
		),
		""
	);
}

$arMenu[] = [
	Loc::getMessage('MENU_IM_MESSENGER_NEW'),
	'/online/',
	[
		'/desktop_app/',
	],
	[
		'counter_id' => 'im-message',
		'menu_item_id' => 'menu_im_messenger',
		'my_tools_section' => true,
		'can_be_first_item' => false
	],
	''
];

if
(
	CopilotService::shouldShowInLeftMenu()
	&& ToolsManager::getInstance()->checkAvailabilityByToolId('copilot')
)
{
	$arMenu[] = [
		CopilotService::getAgentName(),
		'/online/?IM_COPILOT',
		[
			'/desktop_app/?IM_COPILOT',
		],
		[
			'menu_item_id' => 'menu_im_copilot',
			'can_be_first_item' => false,
		],
		'',
	];
}

if (
	ToolsManager::getInstance()->checkAvailabilityByToolId('collab')
	&& (new CollabProviderData())->isAvailable()
)
{
	$arMenu[] = [
		Loc::getMessage('MENU_IM_MESSENGER_COLLAB'),
		'/online/?IM_COLLAB',
		[
			'/desktop_app/?IM_COLLAB'
		],
		[
			'menu_item_id' => 'menu_im_collab',
			'can_be_first_item' => false
		],
		''
	];
}

if (Loader::includeModule('call') && \Bitrix\Call\Settings::isSyncPresetEnabled())
{
	$syncItemParams = [
		'menu_item_id' => 'menu_sync',
		'can_be_first_item' => false,
	];

	// Checked apart from the condition above: were it folded in, a portal whose call module lags behind
	// would lose the menu item itself instead of the number on it. The starting number is not declared
	// alongside: this menu reads it out of the portal counters by this very code, see
	// templates/bitrix24/components/bitrix/menu/left_vertical/result_modifier.php.
	if (
		class_exists(\Bitrix\Call\Integration\Intranet\SyncMenuCounter::class)
		&& method_exists(\Bitrix\Call\Integration\Intranet\SyncMenuCounter::class, 'isAvailable')
		&& \Bitrix\Call\Integration\Intranet\SyncMenuCounter::isAvailable()
	)
	{
		$syncItemParams['counter_id'] = \Bitrix\Call\Integration\Intranet\SyncMenuCounter::getCounterId();
	}

	$arMenu[] = [
		Loc::getMessage('MENU_SYNC'),
		'/sync/',
		[],
		$syncItemParams,
		''
	];
}

if (
	Loader::includeModule('sign')
	&& method_exists(\Bitrix\Sign\Config\Storage::class, 'isB2eAvailable')
	&& \Bitrix\Sign\Config\Storage::instance()->isB2eAvailable()
)
{
	$counterId = '';
	$signContainer = \Bitrix\Sign\Service\Container::instance();
    $isCurrentUserHaveAccess = true;
	if (method_exists($signContainer, 'getAccessService'))
	{
		$isCurrentUserHaveAccess = $signContainer->getAccessService()->isCurrentUserHaveAccessToB2eSign();
	}

	if ($isCurrentUserHaveAccess)
	{
		if (method_exists($signContainer, 'getB2eUserToSignDocumentCounterService'))
		{
			$counterService = $signContainer->getB2eUserToSignDocumentCounterService();
			if (method_exists($counterService, 'getCounterId'))
			{
				$counterId = $counterService->getCounterId();
			}
		}

		if (enum_exists(\Bitrix\Sign\Type\CounterType::class))
		{
			$counterId = \Bitrix\Sign\Type\CounterType::SIGN_B2E_MY_DOCUMENTS->value;
		}

		$menuSignB2eTitle = Loc::getMessage('MENU_SIGN_B2E');
		if (\Bitrix\Main\Application::getInstance()->getLicense()->getRegion() === 'ru')
		{
			IncludeModuleLangFile(
				$_SERVER["DOCUMENT_ROOT"] . "/bitrix/modules/intranet/public_bitrix24/.superleft.menu_ext.ru_region.php"
			);
			$menuSignB2eTitle = Loc::getMessage('MENU_SIGN_B2E_GOSKEY');
		}

		$arMenu[] = [
			$menuSignB2eTitle,
			'/sign/b2e/',
			[],
			[
				'counter_id' => $counterId,
				'menu_item_id' => 'menu_sign_b2e',
				'my_tools_section' => true,
				'can_be_first_item' => true,
			],
			''
		];
	}
}

if (Loader::includeModule('sign') && \Bitrix\Sign\Config\Storage::instance()->isAvailable())
{
	$arMenu[] = [
		Loc::getMessage('MENU_SIGN_MSGVER_1'),
		'/sign/',
		[],
		[
			'menu_item_id' => 'menu_sign',
			'my_tools_section' => true,
			'can_be_first_item' => true,
		],
		''
	];
}

if (CModule::IncludeModule("intranet") && CIntranetUtils::IsExternalMailAvailable())
{
	$warningLink = $mailLink = \Bitrix\Main\Config\Option::get('intranet', 'path_mail_client', '/mail/');

	$mailUri = new Uri($mailLink);
	$mailUri->addParams(['source' => 'left_menu']);
	$mailLink = $mailUri->getUri();

	$arMenu[] = array(
		GetMessage("MENU_MAIL"),
		$mailLink,
		array(),
		array(
			"counter_id" => "mail_unseen",
			"warning_link" => $warningLink,
			"warning_title" => GetMessage("MENU_MAIL_CHANGE_SETTINGS"),
			"menu_item_id" => "menu_external_mail",
		),
		""
	);
}

if ($isNewProjectsOn)
{
	$trackCreateStart = "BX.Socialnetwork.V2.Lib.trackProjectCreateStart({ element: 'left_menu', kind: 'project' });";

	$projectSubLink = 'javascript:'
		. " BX.Runtime.loadExtension('socialnetwork.v2.lib.event-sender')"
		. ' .then(function() { ' . $trackCreateStart . ' })'
		. ' .catch(function() {});'
		. " BX.Messenger.Public.openChatCreation('collab');";
}
else
{
	$projectSubLink = "/company/personal/user/".$userId."/groups/create/";
}

if (
	Loader::includeModule('tasks')
	&& class_exists('\Bitrix\Tasks\Util\Restriction\Bitrix24Restriction\Limit\ProjectLimit')
)
{
	$isProjectLimitExceeded = !ProjectLimit::isFeatureEnabled();
	if (ProjectLimit::canTurnOnTrial())
	{
		$isProjectLimitExceeded = false;
	}
	if ($isProjectLimitExceeded)
	{
		$projectSubLink = 'javascript:' . ProjectLimit::getLimitLockClick(ProjectLimit::getFeatureId());
	}
}

//groups
$groupsMessageKey = ($isNewProjectsOn ? 'MENU_PROJECT_SECTION' : 'MENU_GROUP_SECTION');
$arMenu[] = [
	GetMessage($groupsMessageKey),
	"/workgroups/",
	[],
	[
		"real_link" => getLeftMenuItemLink(
			"sonetgroups_panel_menu",
			"/workgroups/"
		),
		\Bitrix\Intranet\UI\LeftMenu\EntryLink::PARAM => ['c_element' => 'left_menu'],
		"sub_link" => $projectSubLink,
		"class" => $isNewProjectsOn ? "menu-all-projects" : "",
		"menu_item_id" => "menu_all_groups",
		"top_menu_id" => "sonetgroups_panel_menu",
		// todo oh 'counter_id' => 'workgroups',
	],
	""
];

$isSpacesAvailable = (
	Loader::includeModule('socialnetwork')
	&& \Bitrix\Socialnetwork\Space\Service::isAvailable(true)
);
if ($isSpacesAvailable)
{
	$arMenu[] = [
		GetMessage('MENU_GROUP_SPACES'),
		'/spaces/',
		[],
		[
			'menu_item_id' => 'menu_all_spaces',
			'counter_id' => 'spaces',
		],
		''
	];
}

if (Loader::includeModule('intranet') && AutomationSection::isAvailable())
{
	$automationItem = AutomationSection::getRootMenuItem();
	$automationItem[3]['real_link'] = getLeftMenuItemLink(
		"top_menu_id_automation",
		!empty($automationItem[3]['first_item_url']) ? $automationItem[3]['first_item_url'] : $automationItem[1]
	);

	$arMenu[] = $automationItem;
}

if (
	Loader::includeModule('bizproc')
	&& \Bitrix\Main\Config\Feature::isEnabled(\Bitrix\Bizproc\Public\Feature\AiAgent\AiAgentSectionFlag::class)
)
{
	$arMenu[] = [
		Loc::getMessage('MENU_AI_AGENTS'),
		'/bizproc/ai/agents/',
		[],
		[
			'real_link' => getLeftMenuItemLink(
				'menu_ai_agents',
				'/bizproc/ai/agents/'
			),
			'menu_item_id' => 'menu_ai_agents',
			'top_menu_id' => 'top_menu_menu_ai_agents',
		],
		'',
	];
}

//marketplace
if (\Bitrix\Intranet\Integration\Market\Label::isRenamedMarket())
{
	$itemLabel = GetMessage('MENU_MARKETPLACE_APPS_2_MSGVER_1');
}
else
{
	$itemLabel = GetMessage('MENU_MARKETPLACE_APPS_2');
}
$arMenu[] = array(
	$itemLabel,
	Marketplace::getMainDirectory(),
	array(),
	array(
		"real_link" => getLeftMenuItemLink(
			"top_menu_id_marketplace",
			Marketplace::getMainDirectory(),
		),
		"class" => "menu-apps",
		"menu_item_id" => "menu_marketplace_sect",
		"top_menu_id" => "top_menu_id_marketplace"
	),
	""
);

$arMenu[] = [
	GetMessage("MENU_DEVOPS"),
	"/devops/",
	[],
	[
		"real_link" => getLeftMenuItemLink(
			"top_menu_id_devops",
			"/devops/"
		),
		"class" => "menu-devops",
		"menu_item_id" => "menu_devops_sect",
		"top_menu_id" => "top_menu_id_devops",
	],
	"",
];

if ((new \Bitrix\Intranet\Internal\Integration\AiAssistant\RemoteMcp())->isLeftMenuItemAvailable())
{
	$arMenu[] = [
		Loc::getMessage('MENU_MCP_INTEGRATIONS'),
		'/mcp/',
		[],
		[
			'menu_item_id' => 'menu_mcp_integrations',
		],
		'',
	];
}

$arMenu[] = [
	GetMessage('MENU_EMPLOYEE'),
	'/company/',
	[
		'/timeman/',
		'/kb/',
		'/conference/',
	],
	[
		'real_link' => getLeftMenuItemLink(
			'top_menu_id_company',
			'/company/'
		),
		'class' => 'menu-company',
		'menu_item_id' => 'menu_company',
		'top_menu_id' => 'top_menu_id_company',
		'counter_id' => \Bitrix\Intranet\Invitation::getTotalInvitationCounterId(),
	],
	'',
];

if (Loader::includeModule("bitrix24"))
{
	$arMenu[] = array(
		GetMessage("MENU_TARIFF"),
		(Bitrix\Bitrix24\CurrentUser::get()->canDoOperation('bitrix24_config') || CBitrix24::canAllBuyLicense())
			? '/settings/license.php'
			: '/settings/license_all.php',
		array(),
		array(
			"class" => "menu-tariff",
			"menu_item_id" => "menu_tariff",
		),
		""
	);
}

if (
	!IsModuleInstalled("bitrix24") && $GLOBALS['USER']->IsAdmin()
)
{
	$arMenu[] = array(
		GetMessage("MENU_SETTINGS_SECTION"),
		"/settings/configs/?analyticContext=left_menu_main",
		array(),
		array(
			"real_link" => getLeftMenuItemLink(
				"top_menu_id_settings_configs",
				"/settings/configs/?analyticContext=left_menu_main"
			),
			"class" => "menu-settings",
			"menu_item_id" => "menu_configs_sect",
			"top_menu_id" => "top_menu_id_settings_configs"
		),
		""
	);
}

$pageManager = \Bitrix\Main\DI\ServiceLocator::getInstance()->get('intranet.customSection.manager');
$pageManager->appendSuperLeftMenuSections($arMenu);

$aMenuLinks = $arMenu;
