<?

use Bitrix\Intranet\Integration\Socialnetwork\Collab\CollabProviderData;
use Bitrix\Intranet\Settings\Tools\ToolsManager;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;

if(!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)die();
IncludeModuleLangFile($_SERVER["DOCUMENT_ROOT"]."/bitrix/modules/intranet/public_bitrix24/extranet/.superleft.menu_ext.php");
global $CACHE_MANAGER, $USER;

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

$extEnabled = Loader::includeModule('extranet');
$USER_ID = $USER->GetID();
$isCollaber = $extEnabled && \Bitrix\Extranet\Service\ServiceContainer::getInstance()->getCollaberService()->isCollaberById($USER_ID);

$diskEnabled = \Bitrix\Main\Config\Option::get('disk', 'successfully_converted', false);
$arMenu = [
	[
		Loc::getMessage('MENU_IM_MESSENGER_NEW'),
		'/extranet/online/',
		[
			'/extranet/desktop_app/',
		],
		[
			'counter_id' => 'im-message',
			'menu_item_id' => 'menu_im_messenger',
			'my_tools_section' => true,
		],
		''
	]
];

if (!$isCollaber)
{
	$arMenu[] = [
		Loc::getMessage('MENU_LIVE_FEED3'),
		'/extranet/index.php',
		[],
		['name' => 'live_feed', 'counter_id' => 'live-feed', 'menu_item_id' => 'menu_live_feed'],
		'',
	];
	$arMenu[] = [
		Loc::getMessage('MENU_BLOG'),
		'/extranet/contacts/personal/user/' . $USER_ID . '/blog/',
		[],
		[
			'real_link' => getLeftMenuItemLink(
				'blog_messages_panel_menu',
				'/extranet/contacts/personal/user/' . $USER_ID . '/blog/'
			),
			'counter_id' => 'blog_post',
			'menu_item_id' => 'menu_blog',
			'top_menu_id' => 'blog_messages_panel_menu'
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
		'/extranet/online/?IM_COLLAB',
		[
			'/extranet/desktop_app/?IM_COLLAB'
		],
		[
			'menu_item_id' => 'menu_im_collab',
		],
		'',
	];
}

if (Loader::includeModule('call') && \Bitrix\Call\Settings::isSyncPresetEnabled())
{
	$syncItemParams = [
		'menu_item_id' => 'menu_sync',
	];

	// Checked apart from the condition above: were it folded in, a portal whose call module lags behind
	// would lose the menu item itself instead of the number on it. The starting number is not declared
	// alongside: this menu reads it out of the portal counters by this very code, see
	// templates/bitrix24/components/bitrix/menu/left_vertical/result_modifier.php.
	if (class_exists(\Bitrix\Call\Integration\Intranet\SyncMenuCounter::class))
	{
		$syncItemParams['counter_id'] = \Bitrix\Call\Integration\Intranet\SyncMenuCounter::getCounterId();
	}

	$arMenu[] = [
		Loc::getMessage('MENU_SYNC'),
		'/extranet/sync/',
		[],
		$syncItemParams,
		'',
	];
}

$arMenu[] = [
	Loc::getMessage('MENU_TASKS'),
	'/extranet/contacts/personal/user/' . $USER_ID . '/tasks/',
	[],
	[
		'real_link' => getLeftMenuItemLink(
			'tasks_panel_menu',
			'/extranet/contacts/personal/user/' . $USER_ID . '/tasks/'
		),
		'name' => 'tasks',
		'counter_id' => 'tasks_total',
		'top_menu_id' => 'tasks_panel_menu',
		'menu_item_id' => 'menu_tasks',
		'sub_link' => '/extranet/contacts/personal/user/' . $USER_ID . '/tasks/task/edit/0/?ta_sec=left_menu&ta_el=create_button',
	],
	''
];
$arMenu[] = [
	$isCollaber ? Loc::getMessage('MENU_FILES_COLLAB') : Loc::getMessage('MENU_FILES'),
	'/extranet/contacts/personal/user/' . $USER_ID . ($diskEnabled === 'Y' ? '/disk/path/' : '/files/lib/'),
	[],
	[
		'menu_item_id' => 'menu_files',
	],
	'',
];

if ($isCollaber)
{
	$arMenu[] = [
		Loc::getMessage('MENU_CALENDAR'),
		"/extranet/contacts/personal/user/".$USER_ID."/calendar/",
		array(),
		array(
			"real_link" => getLeftMenuItemLink(
				"top_menu_id_calendar",
				"/extranet/contacts/personal/user/".$USER_ID."/calendar/"
			),
			"menu_item_id" => "menu_calendar",
			"sub_link" => "/extranet/contacts/personal/user/" . $USER_ID . "/calendar/?EVENT_ID=NEW",
			"counter_id" => "calendar",
			"top_menu_id" => "top_menu_id_calendar",
		),
		""
	];
}

$isNewProjectsOn = (
	class_exists(\Bitrix\Socialnetwork\V2\Feature::class)
	&& \Bitrix\Socialnetwork\V2\Feature::isNewProjectsOn()
);
if (
	$extEnabled
	&& (!$isCollaber || $isNewProjectsOn)
	&& CModule::IncludeModule("socialnetwork")
)
{
	$groupsMessageKey = ($isNewProjectsOn ? 'MENU_PROJECTS' : 'MENU_GROUPS');

	$arMenu[] = array(
		GetMessage($groupsMessageKey),
		"/extranet/workgroups/",
		array(),
		array(
			"class" => $isNewProjectsOn ? "menu-all-projects" : "menu-groups-extranet",
			"real_link" => getLeftMenuItemLink(
				"sonetgroups_panel_menu",
				"/extranet/workgroups/"
			),
			"menu_item_id"=>"menu_all_groups",
			"top_menu_id" => "sonetgroups_panel_menu",
			// todo oh 'counter_id' => 'workgroups',
		),
		""
	);

	$groups = CSocNetUserToGroup::GetList(
		["GROUP_NAME" => "ASC"],
		[
			"USER_ID" => $USER_ID,
			"<=ROLE" => SONET_ROLES_USER,
			"GROUP_ACTIVE" => "Y",
			"!GROUP_CLOSED" => "Y",
			"GROUP_SITE_ID" => CExtranet::GetExtranetSiteID()
		],
		false,
		["nTopCount" => 50],
		["ID", "GROUP_ID", "GROUP_NAME", "GROUP_SITE_ID", 'GROUP_TYPE']
	);

	$groupsData = [];
	while ($group = $groups->GetNext())
	{
		$groupsData[(int)$group['GROUP_ID']] = $group;
	}

	$chatIds = \Bitrix\Socialnetwork\Integration\Im\Chat\Workgroup::getChatData(['group_id' => array_keys($groupsData)]);

	foreach ($groupsData as $groupId => $groupData)
	{
		$arMenu[] = [
			$groupData["GROUP_NAME"],
			\Bitrix\Socialnetwork\Site\GroupUrl::get(
				$groupId,
				$groupData['GROUP_TYPE'],
				['chatId' => $chatIds[$groupId] ?? 0]
			),
			[],
			[],
			"",
		];
	}
}

if (defined("BX_COMP_MANAGED_CACHE"))
{
	$CACHE_MANAGER->RegisterTag('sonet_group');
	$CACHE_MANAGER->RegisterTag('sonet_user2group_U'.$USER_ID);
	$CACHE_MANAGER->RegisterTag("bitrix24_left_menu");
}

if (!$isCollaber)
{
	$arMenu[] = array(
		GetMessage("MENU_CONTACT"),
		"/extranet/contacts/",
		array(),
		array(
			"real_link" => getLeftMenuItemLink(
				"top_menu_id_extranet_contacts",
				"/extranet/contacts/"
			),
			"menu_item_id" => "menu_company",
			"top_menu_id" => "top_menu_id_extranet_contacts",
		),
		""
	);
}

$aMenuLinks = array_merge($arMenu, $aMenuLinks);
?>
