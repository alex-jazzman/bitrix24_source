<?php

use Bitrix\Intranet\Integration\Templates\Air\AirTemplate;
use Bitrix\Intranet\UI\LeftMenu\EntryLink;
use Bitrix\Intranet\UI\LeftMenu\Menu;
use Bitrix\Intranet\UI\LeftMenu\MenuItem\ItemUserFavorites;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\ModuleManager;
use Bitrix\Main\UI\Extension;
use Bitrix\UI\Counter\Counter;
use Bitrix\UI\Counter\CounterSize;

if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}
CJSCore::Init([
	'ui.dialogs.messagebox',
	'intranet.menu.analytics',
	'ui.icon-set',
	'ui.icon-set.outline',
	'ui.system.skeleton',
	'main.loader',
]);

if (Extension::getConfig('intranet.invitation-popup') !== null)
{
	Extension::load('intranet.invitation-popup');
}

$isCompositeMode = defined("USE_HTML_STATIC_CACHE") ? true : false;
$this->setFrameMode(true);

if (empty($arResult))
{
	return;
}

$sumHiddenCounters = 0;
$arHiddenItemsCounters = array();
$arAllItemsCounters = array();
$mainPage = new \Bitrix\Intranet\Site\FirstPage\MainFirstPage();
$siteUrl = htmlspecialcharsbx(SITE_DIR);
$isMainPageEnabled = $mainPage->isEnabled();
$isMainToolPickerEnabled = $arResult['IS_MAIN_TOOL_PICKER_ENABLED'] ?? false;
$mainToolRenderRevision = hash('sha256', \Bitrix\Main\Web\Json::encode([
	'isMainToolPickerEnabled' => $isMainToolPickerEnabled,
	'siteId' => SITE_ID,
	'userId' => (int)\Bitrix\Intranet\CurrentUser::get()->getId(),
	'effective' => $arResult['MAIN_TOOL_EFFECTIVE_STATE'] ?? null,
	'presetId' => $isMainToolPickerEnabled ? $arResult['CURRENT_PRESET_ID'] : null,
	'isMainPageEnabled' => $isMainToolPickerEnabled ? $isMainPageEnabled : null,
]));
$showAiAssistantWidget = ModuleManager::isModuleInstalled('aiassistant')
	&& Option::get('aiassistant', 'marta_registration_enabled') === 'Y'
;
?>

<nav tabindex="-1" aria-label="<?=Loc::getMessage('MENU_NAV_ARIA_LABEL_2')?>" class="menu-items-block menu-items-view-mode <?= $showAiAssistantWidget ? '--with-ai' : '' ?>" id="menu-items-block" data-main-tool-render-revision="<?= $mainToolRenderRevision ?>">
	<div class="menu-items-header">
		<div class="menu-items-header__menu-swticher">
			<button type="button"
				class="menu-switcher"
				aria-label="<?=Loc::getMessage(Menu::isCollapsed() ? 'MENU_EXPAND' : 'MENU_COLLAPSE')?>"
				aria-expanded="<?= Menu::isCollapsed() ? 'false' : 'true'?>"
			>
				<span class="menu-switcher__icon" aria-hidden="true"></span>
			</button>
		</div>
		<a href="<?= $siteUrl ?>" class="menu-items-header__logo">
			<span class="menu-items-header__logo-text"><?=Loc::getMessage('MENU_HEADER_LOGO_TEXT')?></span>
			<span class="menu-items-header__logo-number">24</span>
		</a>
		<div class="menu-items-header-title"><?=Loc::getMessage("MENU_EXPAND")?></div>
	</div>

	<div class="menu-items-body">
		<div class="menu-items-body-inner"><?
		foreach (array("show", "hide") as $status)
		{
			if ($status === "hide")
			{
				?><div class="menu-item-favorites-more" id="left-menu-hidden-items-block" inert><?
					?><ul class="menu-items-fav-more-block" id="left-menu-hidden-items-list"><?
						?><li class="menu-item-separator" id="left-menu-hidden-separator">
							<span class="menu-item-sepor-text-line"></span><?
							?><span class="menu-item-sepor-text"><?=Loc::getMessage("MENU_HIDDEN_ITEMS")?></span>
							<span class="menu-item-sepor-text-line"></span><?
						?></li><?
			}
			else
			{
				?><ul class="menu-items"><?
					?><li class="menu-items-empty-li" id="left-menu-empty-item" aria-hidden="true"></li><?
			}

			if (isset($arResult["ITEMS"][$status]) && is_array($arResult["ITEMS"][$status]))
			{
				$chain = [];
				foreach ($arResult["ITEMS"][$status] as $item)
				{
					if ($item["PERMISSION"] <= "D")
					{
						continue;
					}

					$counterId = "";
					$counter = 0;
					$counterValues = [];
					if (array_key_exists("counter_id", $item["PARAMS"]) && $item["PARAMS"]["counter_id"] <> '')
					{
						switch ($item['PARAMS']['counter_id'])
						{
							case 'live-feed':
								$counterId = \CUserCounter::LIVEFEED_CODE;
								break;
							default:
								$counterId = $item['PARAMS']['counter_id'];
						}

						$counter = array_key_exists($counterId, $arResult["COUNTERS"]) ? $arResult["COUNTERS"][$counterId] : 0;
					}
					foreach ($item['PARAMS']['aggregate_counter_ids'] ?? [] as $aggregateCounterId)
					{
						if ($aggregateCounterId === 'live-feed')
						{
							$aggregateCounterId = \CUserCounter::LIVEFEED_CODE;
						}
						$counterValues[$aggregateCounterId] = $arResult['COUNTERS'][$aggregateCounterId] ?? 0;
					}
					if ($counterValues !== [])
					{
						$counter = array_sum($counterValues);
					}

					if ($counterId)
					{
						if ($counterValues !== [])
						{
							foreach ($counterValues as $aggregateCounterId => $aggregateCounterValue)
							{
								if ($aggregateCounterValue > 0)
								{
									$arAllItemsCounters[$aggregateCounterId] = $aggregateCounterValue;
								}
							}
						}
						elseif ($counter > 0)
						{
							$arAllItemsCounters[$counterId] = $counter;
						}

						if ($status == "hide")
						{
							$sumHiddenCounters += $counter;
							$arHiddenItemsCounters[] = $counterId;
						}
					}

					$addLinks = "";
					if (isset($item["ADDITIONAL_LINKS"]) && is_array($item["ADDITIONAL_LINKS"]))
					{
						$addLinks = implode(",", $item["ADDITIONAL_LINKS"]);
					}

					if (isset($item["PARAMS"]["real_link"]))
					{
						$addLinks .= ($addLinks === "" ? "" : ",").$item["LINK"];
					}

					$curLink = '';
					if (isset($item["PARAMS"]["real_link"]) && is_string($item["PARAMS"]["real_link"]))
					{
						$curLink = $item["PARAMS"]["real_link"];
					}
					else
					{
						$curLink = isset($item["LINK"]) && is_string($item["LINK"]) ? $item["LINK"] : '';
					}

					if (preg_match("~^" . SITE_DIR . "index\\.php~i", $curLink))
					{
						$curLink = SITE_DIR;
					}
					elseif (isset($item["PARAMS"]["onclick"]) && !empty($item["PARAMS"]["onclick"]))
					{
						$curLink = "";
					}

					if (
						$curLink === $GLOBALS['APPLICATION']->getCurPage(false)
						&& ($item['PARAMS'][ItemUserFavorites::PARAM_IS_NEW_PROJECT_SECTION] ?? 'N') !== 'Y'
					)
					{
						\Bitrix\UI\Toolbar\Facade\Toolbar::deleteFavoriteStar();
					}

					$itemId = $item["PARAMS"]["menu_item_id"];
					$customClasses = [];
					$isCustomItem = preg_match("/^[0-9]+$/", $itemId) === 1;
					$isCustomSection =
						isset($item['PARAMS']['is_custom_section'])
							? (bool)$item['PARAMS']['is_custom_section']
							: false
					;

					$itemClass = "menu-item-block";
					if (!$isCustomItem)
					{
						$itemClass .= " " . str_replace("_", "-", $itemId);
					}
					if (isset($item['PARAMS']['class']) && is_string($item['PARAMS']['class']))
					{
						foreach (preg_split('/\s+/', trim($item['PARAMS']['class'])) as $className)
						{
							$className = preg_replace('/[^a-zA-Z0-9_-]/', '', $className);
							if ($className !== '')
							{
								$customClasses[] = $className;
							}
						}
						if (!empty($customClasses))
						{
							$itemClass .= ' ' . implode(' ', $customClasses);
						}
					}

					if ($isCompositeMode === false && $counter > 0 && $counterId <> '')
					{
						$itemClass .= " menu-item-with-index";
					}

					if (IsModuleInstalled("bitrix24") && $item["PARAMS"]["menu_item_id"] == "menu_live_feed")
					{
						$itemClass .= " menu-item-live-feed";
					}

					if (isset($item['IS_GROUP']) && $item['IS_GROUP'] === 'Y')
					{
						$itemClass .= " menu-item-group";
					}
					elseif (
						(!in_array($item["ITEM_TYPE"], ['default', 'main']) || $isCustomItem || $isCustomSection)
						&& empty($customClasses)
					)
					{
						$itemClass .= " menu-item-no-icon-state";
					}

					while ($lastParent = end($chain))
					{
						if (isset($item['GROUP_ID'])
							&& $item['GROUP_ID'] === $lastParent)
						{
							break;
						}
							array_shift($chain);
						?></ul><?
					?></li><?
					}
					?><li id="bx_left_menu_<?=$itemId?>"
						data-status="<?=$status?>"
						data-id="<?=$item["PARAMS"]["menu_item_id"]?>"
						<? if ($item['ITEM_TYPE'] === 'standard'):?>
							data-testid="<?=htmlspecialcharsbx('intranet-left-menu-favorite-' . $item['ID'])?>"
						<?endif ?>
						data-role="<?= isset($item['IS_GROUP']) && $item['IS_GROUP'] === 'Y' ? 'group' : 'item' ?>"
						<? if (isset($item['IS_GROUP']) && $item['IS_GROUP'] === 'Y'):?>
							data-collapse-mode="<?=$item['PARAMS']['collapse_mode']?>"
						<?endif ?>
						data-storage="<?= $item['PARAMS']['storage'] ?? '' ?>"
						data-counter-id="<?=$counterId?>"
						<?php if ($counterValues !== []): ?>
							data-counter-values="<?=htmlspecialcharsbx(\Bitrix\Main\Web\Json::encode($counterValues))?>"
						<?php endif ?>
						data-link="<?=htmlspecialcharsbx($curLink)?>"
						data-all-links="<?=htmlspecialcharsbx($addLinks)?>"
						data-type="<?=$item["ITEM_TYPE"]?>"
						data-delete-perm="<?=$item["DELETE_PERM"]?>"
						<? if (isset($item["PARAMS"]["is_application"])):?>
							data-app-id="<?=$item["PARAMS"]["app_id"]?>"
						<?endif ?>
						<? if (isset($item["PARAMS"]["top_menu_id"])):?>
							data-top-menu-id="<?=$item["PARAMS"]["top_menu_id"]?>"
						<?endif ?>
						<?php if ($item['PARAMS']['is_collaboration_menu'] ?? false): ?>
							data-collaboration-menu="Y"
							data-collaboration-entry-url="<?= htmlspecialcharsbx($item['PARAMS']['collaboration_entry_url']) ?>"
						<?php endif ?>
						data-new-page="<?=(isset($item["OPEN_IN_NEW_PAGE"]) && $item["OPEN_IN_NEW_PAGE"] === "Y" ? "Y" : "N")?>"
						<? if (array_key_exists("can_be_first_item", $item["PARAMS"]) && !$item["PARAMS"]["can_be_first_item"]) :?>
						data-disable-first-item="Y"
						<? endif ?>
						class="<?=$itemClass?>"
					><? if ($item['ITEM_TYPE'] !== 'main'):
						?><span
							class="menu-favorites-btn menu-favorites-draggable"
							aria-hidden="true"
						><?
							?><span class="menu-fav-draggable-icon"></span>
						</span><?endif;

						$itemText = htmlspecialcharsbx(htmlspecialcharsback($item["TEXT"]));
						$isGroup = isset($item['IS_GROUP']) && $item['IS_GROUP'] === 'Y';
						$counterInt = (int)$counter;
						$itemAriaLabel = ($counterId !== '' && !$isCompositeMode && $counterInt > 0)
							? Loc::getMessagePlural('MENU_ITEM_ARIA', $counterInt, ['#ITEM#' => $itemText, '#COUNT#' => $counterInt])
							: $itemText;

						if (isset($item["PARAMS"]["sub_link"])):
							?><a tabindex="-1" aria-hidden="true" href="<?=htmlspecialcharsbx($item["PARAMS"]["sub_link"])?>" class="menu-item-plus" aria-label="<?=Loc::getMessage('MENU_ADD_SUB_ITEM_ARIA', [
								'#TOPIC#' => $itemText,
						])?>">
								<span class="menu-item-plus-icon" aria-hidden="true"></span>
							</a><?
						elseif (isset($item["PARAMS"]["sub_link_onclick"])):
							?><button type="button" class="menu-item-plus" tabindex="-1" aria-hidden="true"
								aria-label="<?=Loc::getMessage('MENU_ADD_SUB_ITEM_ARIA', [
									'#TOPIC#' => $itemText,
								])?>"
								onclick="<?=htmlspecialcharsbx($item["PARAMS"]["sub_link_onclick"])?>">
								<span class="menu-item-plus-icon"></span>
							</button><?
						endif;

						if ($item['ID'] === 'menu_vibecode')
						{
							Extension::load('vibecodeconnector.open-platform');
						}

						if ($isGroup):
						?><button type="button"
							class="menu-item-link"
							aria-label="<?=$itemAriaLabel?>"
							aria-expanded="<?=($item['PARAMS']['collapse_mode'] === 'collapsed') ? 'false' : 'true'?>"
						><?
						else:
						?><a
							class="menu-item-link"
							href="<?=(isset($item["PARAMS"]["onclick"])) ? "javascript:void(0)" : htmlspecialcharsbx(EntryLink::build($curLink, $item["PARAMS"]))?>"
							aria-label="<?=$itemAriaLabel?>"
							<?if (isset($item["OPEN_IN_NEW_PAGE"]) && ($item["OPEN_IN_NEW_PAGE"] === "Y")):?>
								target="_blank"
								rel="noopener"
								data-slider-ignore-autobinding="true"
							<?elseif (($item["PARAMS"][ItemUserFavorites::PARAM_BIND_SLIDER] ?? '') === 'N'):?>
								data-slider-ignore-autobinding="true"
							<?elseif (($item["PARAMS"][ItemUserFavorites::PARAM_BIND_SLIDER] ?? '') === 'Y'):?>
								data-slider-bind="Y"
							<?endif?>
							onclick="<?if (isset($item["PARAMS"]["onclick"])):?>
								<?=htmlspecialcharsbx($item["PARAMS"]["onclick"])?>
							<?elseif ($item['ID'] === 'menu_vibecode'):?>
								BX.Vibecodeconnector.openPlatform(event);
							<?endif?>"><?
						endif;
							?><span class="menu-item-icon-box"><span class="menu-item-icon ui-icon-set__scope" aria-hidden="true"></span></span><?
							?><span class="menu-item-link-text <? echo isset($item["PARAMS"]["is_beta"]) ? ' menu-item-link-beta' : ''?>" data-role="item-text"><?=$itemText?></span><?
							if (isset($item["PARAMS"]["is_beta"]))
							{
								?><span class="menu-item-beta">beta</span><?
							}
							if ($counterId <> '')
							{
								$valueCounter = 0;

								if ($isCompositeMode === false)
								{
									$valueCounter = (int)$counter;
								}

								?>
								<span class="menu-item-index-wrap">
									<?php
										$counter = new Counter(
											useAirDesign: true,
											value: $valueCounter,
											size: CounterSize::SMALL,
											id: 'menu-counter-' . mb_strtolower($item["PARAMS"]["counter_id"]),
											hideIfZero: true,
										);

										echo $counter->render();
									?>
								</span>
							<?
							}
							if ($isGroup):?>
								<span class="menu-item-link-arrow" aria-hidden="true">
									<span class="ui-icon-set --chevron-down-l"></span>
								</span>
							<?endif ?>
						<?php if ($isGroup): ?>
						</button><?
						else:
						?></a><?
						endif;
						$editBtnHideClass = "";
						if (
							$item["PARAMS"]["menu_item_id"] === "menu_all_groups"
							&& $item["PARAMS"]["class"] !== "menu-all-projects"
							&& $arResult["GROUP_COUNT"] > 0
						):
							$editBtnHideClass = " menu-fav-editable-btn-hide";
							?><button type="button" class="menu-item-show-link" id="menu-all-groups-link"><?=Loc::getMessage("MENU_SHOW")?></button><?
						endif;
						if ($item['ITEM_TYPE'] !== 'main' || $arResult['IS_ADMIN']):
						?><span data-role="item-edit-control" class="menu-fav-editable-btn menu-favorites-btn<?=$editBtnHideClass?>" aria-hidden="true" tabindex="-1"><?
							?><span class="menu-favorites-btn-icon"></span><?
						?></span><?php endif;
					?></li><?

					if (isset($item['IS_GROUP']) && $item['IS_GROUP'] === 'Y')
					{
						$chain[] = $item['ID'];

					?><li class="menu-item-group-more" id="bx_left_menu_<?=$itemId?>_parent" data-group-id="<?=$itemId?>" data-role="group-content"><?
						?><ul class="menu-item-group-more-ul"><?
					}
				}
				while ($lastParent = array_shift($chain))
				{
						?></ul><?
					?></li><?
				}
			}

			if ($status === "hide")
			{
						?><li class="menu-items-hidden-empty-li" id="left-menu-hidden-empty-item" aria-hidden="true"></li><?
					?></ul><?
				?></div><?
			}
			else
			{
			?>
				</ul>
			<?
			}
		}
		?>
	</div>
		<?php
		$moreButtonText = Loc::getMessage('MENU_MORE_ITEMS_EXPAND');
		$moreButtonAriaLabel = (!$isCompositeMode && $sumHiddenCounters > 0)
			? Loc::getMessagePlural('MENU_ITEM_ARIA', $sumHiddenCounters, ['#ITEM#' => $moreButtonText, '#COUNT#' => $sumHiddenCounters])
			: $moreButtonText;
	?>
		<button class="menu-item-block menu-expand --footer <?php if (empty($arResult["ITEMS"]["hide"])):?> menu-favorites-more-btn-hidden<?php endif?>"
			data-role="expand-menu-item"
			data-storage=""
			aria-expanded="false"
			aria-label="<?=htmlspecialcharsbx($moreButtonAriaLabel)?>"
		>
			<span class="menu-item-link">
					<span class="menu-item-icon-box" style="">
						<span class="menu-item-icon ui-icon-set__scope" aria-hidden="true"></span>
					</span>
				<span class="menu-item-link-text" id="menu-more-btn-text" data-role="item-text" style=""><?=Loc::getMessage("MENU_MORE_ITEMS_EXPAND")?></span>
				<?php if ($isCompositeMode || $sumHiddenCounters <= 0): ?>
					<span class="menu-item-index-wrap">
							<?php
							$counter = new Counter(
								useAirDesign: true,
								value: 0,
								size: CounterSize::SMALL,
								id: 'menu-hidden-counter',
								hideIfZero: true,
							);

							echo $counter->render();
							?>
						</span>
				<?php else: ?>
					<span class="menu-item-index-wrap">
					<?php
						$counter = new Counter(
							useAirDesign: true,
							value: $sumHiddenCounters,
							size: CounterSize::SMALL,
							id: 'menu-hidden-counter',
							hideIfZero: true,
						);

						echo $counter->render();
					?>
					</span>
				<?php endif; ?>
			</span>
		</button>
	</div>
	<div class="menu-items-footer">
		<div class="menu-items-footer-inner">
			<div class="menu-settings-save-btn">
				<button class="ui-btn --air --wide ui-btn-no-caps --style-outline-accent-2">
					<?=Loc::getMessage("MENU_EDIT_READY_FULL_MSGVER_1")?>
				</button>
			</div>
			<?php if ($arResult['SHOW_SETTINGS_BUTTON']): ?>
			<button class="menu-item-block menu-settings --footer"
				data-role="menu-settings-item"
				data-storage=""
			>
				<span class="menu-item-link" style="">
					<span class="menu-item-icon-box" style="">
						<span class="menu-item-icon ui-icon-set__scope" aria-hidden="true"></span>
					</span>
					<span class="menu-item-link-text" id="menu-settings-btn-text" data-role="item-text" style=""><?=Loc::getMessage("LEFT_MENU_SETTINGS")?></span>
				</span>
			</button>
			<?php endif; ?>
			<?php if (isset($arResult['SHOW_LICENSE_BUTTON']) && $arResult['SHOW_LICENSE_BUTTON']): ?>
				<div class="menu-license-all-wrapper"></div>
			<?php endif; ?>
		</div>
	</div>
</nav>
<div class="left-menu-popup-wrapper" id="left-menu-preset-popup" style="display: none"></div>

<div class="menu-items-stub menu-items-block__scope"></div>
<?

$arJSParams = array(
	"ajaxPath" => $this->GetFolder() . "/ajax.php",
	"isAdmin" => $arResult["IS_ADMIN"],
	"isExtranet" => $arResult["IS_EXTRANET"] ? "Y" : "N",
	"isExtranetInstalled" => ModuleManager::isModuleInstalled('extranet') ? "Y" : "N",
	"isCollapsedMode" => Menu::isCollapsed(),
	"isCustomPresetAvailable" => $arResult["IS_CUSTOM_PRESET_AVAILABLE"] ? "Y" : "N",
	"customPresetExists" => !empty($arResult["CUSTOM_PRESET_EXISTS"]) ? "Y" : "N",
	'availablePresetTools' => $arResult['PRESET_TOOLS_AVAILABILITY'],
	'isMainToolPickerEnabled' => $isMainToolPickerEnabled,
	'settingsPath' => $arResult['SETTINGS_PATH'],
	'isMainPageEnabled' => $isMainPageEnabled ? 'Y' : 'N',
	'inviteDialogLink' => CModule::IncludeModule("bitrix24") && CBitrix24::isInvitingUsersAllowed()
		? CIntranetInviteDialog::GetInviteDialogLink([
			'analyticsLabel' => [
				'analyticsLabel[source]' => 'leftMenu',
			]
		]) : '',
	'showSitemapMenuItem' => $arResult['SHOW_SITEMAP_BUTTON'],
	'showLicenseButton' => $arResult['SHOW_LICENSE_BUTTON'] ?? false,
	'licenseButtonPath' => $arResult['B24_LICENSE_PATH'] ?? '',
	'isMessengerEmbedded' => AirTemplate::isMessengerEmbedded() ? 'Y' : 'N',
	'currentPresetId' => $arResult['CURRENT_PRESET_ID'],
);
?>

<script>
BX.message({
	add_to_favorite: '<?=CUtil::JSEscape(GetMessage('MENU_ADD_TO_FAVORITE'))?>',
	delete_from_favorite: '<?=CUtil::JSEscape(GetMessage('MENU_DELETE_FROM_FAVORITE'))?>',
	hide_item: '<?=CUtil::JSEscape(GetMessage('MENU_HIDE_ITEM_MSGVER_1'))?>',
	show_item: '<?=CUtil::JSEscape(GetMessage('MENU_SHOW_ITEM_MSGVER_1'))?>',
	delete_from_favorite_all: '<?=CUtil::JSEscape(GetMessage('MENU_DELETE_FROM_FAVORITE_ALL'))?>',
	MENU_SET_MAIN_PAGE: '<?=GetMessageJS("MENU_SET_MAIN_PAGE_MSGVER_1")?>',
	MENU_OPEN_SETTINGS_MAIN_PAGE: '<?=GetMessageJS("MENU_OPEN_SETTINGS_MAIN_PAGE")?>',
	more_items_hide: '<?=CUtil::JSEscape(GetMessage('MENU_MORE_ITEMS_COLLAPSE'))?>',
	more_items_show: '<?=CUtil::JSEscape(GetMessage('MENU_MORE_ITEMS_EXPAND'))?>',
	edit_error: '<?=CUtil::JSEscape(GetMessage('MENU_ITEM_EDIT_ERROR'))?>',
	set_rights: '<?=CUtil::JSEscape(GetMessage('MENU_ITEM_SET_RIGHTS'))?>',
	menu_show: '<?=CUtil::JSEscape(GetMessage('MENU_SHOW'))?>',
	menu_hide: '<?=CUtil::JSEscape(GetMessage('MENU_HIDE'))?>',
	SORT_ITEMS: '<?=GetMessageJS("MENU_SORT_ITEMS")?>',
	LEFT_MENU_SETTINGS_ITEM_B24_SETTINGS: '<?=GetMessageJS("LEFT_MENU_SETTINGS_ITEM_B24_SETTINGS")?>',
	LEFT_MENU_SETTINGS_ITEM_MESSENGER_SETTINGS: '<?=GetMessageJS("LEFT_MENU_SETTINGS_ITEM_MESSENGER_SETTINGS")?>',
	LEFT_MENU_SETTINGS_ITEM_MENU_SETTINGS: '<?=GetMessageJS("LEFT_MENU_SETTINGS_ITEM_MENU_SETTINGS")?>',
	MENU_ADD_SELF_PAGE: '<?=GetMessageJS("MENU_ADD_SELF_PAGE")?>',
	MENU_EDIT_SELF_PAGE: '<?=GetMessageJS("MENU_EDIT_SELF_PAGE")?>',
	MENU_SET_DEFAULT: '<?=GetMessageJS("MENU_SET_DEFAULT")?>',
	MENU_SET_DEFAULT2: '<?=GetMessageJS("MENU_SET_DEFAULT2")?>',
	MENU_ADD_BUTTON: '<?=GetMessageJS("MENU_ADD_BUTTON")?>',
	MENU_ITEM_NAME: '<?=GetMessageJS("MENU_ITEM_NAME")?>',
	MENU_ITEM_LINK: '<?=GetMessageJS("MENU_ITEM_LINK")?>',
	MENU_SET_DEFAULT_CONFIRM: '<?=GetMessageJS("MENU_SET_DEFAULT_CONFIRM")?>',
	MENU_SET_DEFAULT_CONFIRM_BUTTON: '<?=GetMessageJS("MENU_SET_DEFAULT_CONFIRM_BUTTON")?>',
	MENU_DELETE_SELF_ITEM: '<?=GetMessageJS("MENU_DELETE_SELF_ITEM")?>',
	MENU_DELETE_SELF_ITEM_CONFIRM: '<?=GetMessageJS("MENU_DELETE_SELF_ITEM_CONFIRM")?>',
	MENU_ADD_ITEM_TO_ALL: '<?=GetMessageJS("MENU_ADD_ITEM_TO_ALL")?>',
	MENU_DELETE_ITEM_FROM_ALL: '<?=GetMessageJS("MENU_DELETE_ITEM_FROM_ALL")?>',
	MENU_REMOVE_STANDARD_ITEM: '<?=GetMessageJS("MENU_REMOVE_STANDARD_ITEM")?>',
	MENU_OPEN_IN_NEW_PAGE: '<?=GetMessageJS("MENU_OPEN_IN_NEW_PAGE")?>',
	MENU_ADD_PAGE_TO_LEFT_MENU: '<?=GetMessageJS("MENU_ADD_PAGE_TO_LEFT_MENU")?>',
	MENU_DELETE_PAGE_FROM_LEFT_MENU: '<?=GetMessageJS("MENU_DELETE_PAGE_FROM_LEFT_MENU")?>',
	MENU_CANCEL: '<?=GetMessageJS("MENU_CANCEL")?>',
	MENU_DELETE: '<?=GetMessageJS("MENU_DELETE")?>',
	MENU_ERROR_OCCURRED: '<?=GetMessageJS("MENU_ERROR_OCCURRED")?>',
	MENU_MAIN_TOOL_PICKER_ERROR: '<?=GetMessageJS("MENU_MAIN_TOOL_PICKER_ERROR")?>',
	MENU_MAIN_TOOL_PICKER_FORCED: '<?=GetMessageJS("MENU_MAIN_TOOL_PICKER_FORCED")?>',
	MENU_MAIN_TOOL_PICKER_ACCESS_DENIED: '<?=GetMessageJS("MENU_MAIN_TOOL_PICKER_ACCESS_DENIED")?>',
	MENU_MAIN_TOOL_PICKER_UNAVAILABLE: '<?=GetMessageJS("MENU_MAIN_TOOL_PICKER_UNAVAILABLE")?>',
	MENU_MAIN_TOOL_PICKER_CLOSE: '<?=GetMessageJS("MENU_MAIN_TOOL_PICKER_CLOSE")?>',
	MENU_ITEM_WAS_ADDED_TO_LEFT: '<?=GetMessageJS("MENU_ITEM_WAS_ADDED_TO_LEFT")?>',
	MENU_ITEM_WAS_DELETED_FROM_LEFT: '<?=GetMessageJS("MENU_ITEM_WAS_DELETED_FROM_LEFT")?>',
	MENU_ITEM_WAS_ADDED_TO_ALL: '<?=GetMessageJS("MENU_ITEM_WAS_ADDED_TO_ALL")?>',
	MENU_ITEM_WAS_DELETED_FROM_ALL: '<?=GetMessageJS("MENU_ITEM_WAS_DELETED_FROM_ALL")?>',
	MENU_ITEM_MAIN_PAGE: '<?=GetMessageJS("MENU_ITEM_MAIN_PAGE")?>',
	MENU_EDIT_ITEM: '<?=GetMessageJS("MENU_EDIT_ITEM")?>',
	MENU_RENAME_ITEM: '<?=GetMessageJS("MENU_RENAME_ITEM")?>',
	MENU_SAVE_BUTTON: '<?=GetMessageJS("MENU_SAVE_BUTTON")?>',
	MENU_EMPTY_FORM_ERROR: '<?=GetMessageJS("MENU_EMPTY_FORM_ERROR")?>',
	MENU_SELF_ITEM_FIRST_ERROR: '<?=GetMessageJS("MENU_SELF_ITEM_FIRST_ERROR")?>',
	MENU_FIRST_ITEM_ERROR: '<?=GetMessageJS("MENU_FIRST_ITEM_ERROR_MSGVER_1")?>',
	MENU_COLLAPSE: '<?=GetMessageJS("MENU_COLLAPSE")?>',
	MENU_EXPAND: '<?=GetMessageJS("MENU_EXPAND")?>',
	MENU_CONFIRM_BUTTON: '<?=GetMessageJS("MENU_CONFIRM_BUTTON")?>',
	MENU_DELAY_BUTTON: '<?=GetMessageJS("MENU_DELAY_BUTTON")?>',
	MENU_STAR_TITLE_DEFAULT_PAGE: '<?=GetMessageJS("MENU_STAR_TITLE_DEFAULT_PAGE")?>',
	MENU_STAR_TITLE_DEFAULT_PAGE_DELETE_ERROR: '<?=GetMessageJS("MENU_STAR_TITLE_DEFAULT_PAGE_DELETE_ERROR")?>',
	MENU_ADD_TO_LEFT_MENU: '<?=GetMessageJS("MENU_ADD_TO_LEFT_MENU")?>',
	MENU_DELETE_FROM_LEFT_MENU: '<?=GetMessageJS("MENU_DELETE_FROM_LEFT_MENU")?>',
	MENU_ITEM_MAIN_SECTION_PAGE: '<?=GetMessageJS("MENU_ITEM_MAIN_SECTION_PAGE")?>',
	MENU_TOP_ITEM_LAST_HIDDEN: '<?=GetMessageJS("MENU_TOP_ITEM_LAST_HIDDEN")?>',
	MENU_SAVE_CUSTOM_PRESET: '<?=GetMessageJS("MENU_SAVE_CUSTOM_PRESET2")?>',
	MENU_EDIT_TOOLS: '<?=GetMessageJS("MENU_EDIT_TOOLS")?>',
	MENU_DELETE_CUSTOM_PRESET: '<?=GetMessageJS("MENU_DELETE_CUSTOM_PRESET")?>',
	MENU_CUSTOM_PRESET_POPUP_TITLE: '<?=GetMessageJS("MENU_CUSTOM_PRESET_POPUP_TITLE2")?>',
	MENU_CUSTOM_PRESET_CURRENT_USER: '<?=GetMessageJS("MENU_CUSTOM_PRESET_CURRENT_USER")?>',
	MENU_CUSTOM_PRESET_NEW_USER: '<?=GetMessageJS("MENU_CUSTOM_PRESET_NEW_USER")?>',
	MENU_SET_CUSTOM_PRESET: '<?=GetMessageJS("MENU_SET_CUSTOM_PRESET")?>',
	MENU_CUSTOM_PRESET_SEPARATOR: '<?=GetMessageJS("MENU_CUSTOM_PRESET_SEPARATOR")?>',
	MENU_DELETE_CUSTOM_PRESET_CONFIRM: '<?=GetMessageJS("MENU_DELETE_CUSTOM_PRESET_CONFIRM")?>',
	MENU_CUSTOM_PRESET_SUCCESS: '<?=GetMessageJS("MENU_CUSTOM_PRESET_SUCCESS2")?>',
	MENU_DELETE_CUSTOM_ITEM_FROM_ALL: '<?=GetMessageJS("MENU_DELETE_CUSTOM_ITEM_FROM_ALL")?>',
	MENU_SETTINGS_MODE: '<?=GetMessageJS("MENU_SETTINGS_MODE")?>',
	MENU_EDIT_READY_FULL: '<?=GetMessageJS("MENU_EDIT_READY_FULL_MSGVER_1")?>',
	MENU_UNAVAILABLE_TOOL_POPUP_DESCRIPTION: '<?=GetMessageJS("MENU_UNAVAILABLE_TOOL_POPUP_DESCRIPTION")?>',
	MENU_SITE_MAP: '<?=GetMessageJS("MENU_SITE_MAP")?>',
	MENU_HELP: '<?=GetMessageJS("MENU_HELP")?>',
	MENU_INVITE_USERS: '<?=GetMessageJS("MENU_INVITE_USERS")?>',
	MENU_MY_WORKGROUPS: '<?=GetMessageJS("MENU_MY_WORKGROUPS")?>',
	MENU_MY_WORKGROUPS_EXTRANET: '<?=GetMessageJS("MENU_MY_WORKGROUPS_EXTRANET")?>',
	MENU_MY_WORKGROUPS_FAVORITES: '<?=GetMessageJS("MENU_MY_WORKGROUPS_FAVORITES")?>',
	MENU_ITEM_ARIA_PLURAL_0: '<?=GetMessageJS("MENU_ITEM_ARIA_PLURAL_0")?>',
	MENU_ITEM_ARIA_PLURAL_1: '<?=GetMessageJS("MENU_ITEM_ARIA_PLURAL_1")?>',
	MENU_TOGGLE_FAVORITE_ARIA: '<?=GetMessageJS("MENU_TOGGLE_FAVORITE_ARIA")?>',
	mainpage_settings_path: '<?= (new Bitrix\Intranet\Site\FirstPage\MainFirstPage())->getSettingsPath() ?>',
	MENU_LICENSE_ALL: '<?=GetMessageJS("MENU_LICENSE_ALL")?>',
});
BX.Intranet.LeftMenu = new BX.Intranet.Menu(<?=CUtil::PhpToJSObject($arJSParams)?>);

<?php if (isset($arResult["SHOW_IMPORT_CONFIGURATION"])):?>
	BX.SidePanel.Instance.open('<?=\CUtil::JSEscape($arResult["URL_IMPORT_CONFIGURATION"])?>');
<?php endif;?>
</script>
<?php
$frame = $this->createFrame()->begin('');
$counters = $isCompositeMode ? \CUtil::PhpToJSObject($arAllItemsCounters) : '{}';
?>
	<script>
		BX.Intranet.LeftMenu.updateCounters(<?=$counters?>);
		BX.ready(async () => {
			const menu = document.getElementById('menu-items-block');
			const renderedRevision = menu?.dataset.mainToolRenderRevision;
			const serverRevision = <?= CUtil::PhpToJSObject($mainToolRenderRevision) ?>;
			const isEnabled = <?= CUtil::PhpToJSObject($isMainToolPickerEnabled) ?>;
			BX.Intranet.LeftMenu.setMainToolPickerEnabled?.(isEnabled);
			if (!menu || (!renderedRevision && !isEnabled))
			{
				return;
			}

			const guardKey = 'intranet.mainTool.cacheReload';
			const clearPersistentReloadGuard = () => {
				try
				{
					if (sessionStorage.getItem(guardKey) === serverRevision)
					{
						sessionStorage.removeItem(guardKey);
					}
				}
				catch
				{}

				try
				{
					if (
						history.state?.[guardKey] === serverRevision
						&& Object.getPrototypeOf(history.state) === Object.prototype
					)
					{
						const state = { ...history.state };
						delete state[guardKey];
						history.replaceState(state, '');
					}
				}
				catch
				{}
			};

			if (renderedRevision === serverRevision)
			{
				delete menu.dataset.mainToolCacheReload;
				clearPersistentReloadGuard();
				return;
			}

			if (menu.dataset.mainToolCacheReload === serverRevision)
			{
				return;
			}
			menu.dataset.mainToolCacheReload = serverRevision;

			let canReload = false;
			try
			{
				if (sessionStorage.getItem(guardKey) === serverRevision)
				{
					return;
				}
				sessionStorage.setItem(guardKey, serverRevision);
				canReload = sessionStorage.getItem(guardKey) === serverRevision;
			}
			catch
			{
				try
				{
					const state = history.state;
					if (state?.[guardKey] === serverRevision)
					{
						return;
					}
					if (state === null || Object.getPrototypeOf(state) === Object.prototype)
					{
						history.replaceState({ ...state, [guardKey]: serverRevision }, '');
						canReload = history.state?.[guardKey] === serverRevision;
					}
				}
				catch
				{
					canReload = false;
				}
			}

			try
			{
				await BX.ajax.runAction('intranet.leftmenu.clearCache', {
					data: {},
				});
				if (canReload)
				{
					window.location.reload();
				}
			}
			catch (error)
			{
				clearPersistentReloadGuard();
				console.error('Unable to refresh the left menu cache', error);
			}
		});
	</script>
<?
$frame->end();
