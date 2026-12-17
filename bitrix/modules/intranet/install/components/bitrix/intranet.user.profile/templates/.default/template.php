<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var CBitrixComponentTemplate $this */
/** @var array $arParams */
/** @var array $arResult */
/** @global CDatabase $DB */
/** @global CUser $USER */
/** @global CMain $APPLICATION */
/** @var CBitrixComponent $component */
/** @var string $templateFolder */

use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Page;
use Bitrix\Main\Web\Json;
use Bitrix\Main\Web\Uri;
use Bitrix\UI;

$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
$APPLICATION->SetPageProperty('BodyClass', ($bodyClass ? $bodyClass.' ' : '') . 'no-all-paddings no-background');
$isRenamedIntegrator = \Bitrix\Intranet\Public\Service\IntegratorService::createByDefault()->isRenamedIntegrator();

\Bitrix\Main\UI\Extension::load([
	'ui.buttons',
	'ui.alerts',
	'ui.tooltip',
	'ui.hint',
	'ui.icons.b24',
	'ui.icon-set.solid',
	'ui.design-tokens',
	'ui.fonts.opensans',
	'ui.avatar-editor',
	'avatar_editor',
	'ui.avatar',
	'ui.fonts.inter',
	'intranet.transfer-to-intranet',
	'intranet.push-otp.menu',
	'intranet.fire-employee-wizard',
	'intranet.user.department-popup',
	'intranet.fire-system-user-wizard',
]);

CJSCore::Init("loader");

if (!$arResult['Permissions']['view'])
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.sidepanel.wrapper',
		'',
		[
			'POPUP_COMPONENT_NAME' => 'bitrix:socialnetwork.entity.error',
			'POPUP_COMPONENT_TEMPLATE_NAME' => '',
			'POPUP_COMPONENT_PARAMS' => [
				'ENTITY' => 'USER',
			],
		]
	);

	return;
}

Page\Asset::getInstance()->addJs($templateFolder.'/js/utils.js');
Page\Asset::getInstance()->addJs($templateFolder.'/js/grats.js');
Page\Asset::getInstance()->addJs($templateFolder.'/js/profilepost.js');
Page\Asset::getInstance()->addJs($templateFolder.'/js/tags.js');
Page\Asset::getInstance()->addJs($templateFolder.'/js/tags-users-popup.js');
Page\Asset::getInstance()->addJs($templateFolder.'/js/form-entity.js');
Page\Asset::getInstance()->addCss('/bitrix/components/bitrix/socialnetwork.blog.blog/templates/.default/style.css');

UI\Toolbar\Facade\Toolbar::deleteFavoriteStar();
if (!$arResult['IS_CURRENT_USER_COLLABER'] && !in_array($arResult["User"]["STATUS"], ['email', 'extranet', 'collaber']))
{
	$APPLICATION->includeComponent(
		'bitrix:intranet.binding.menu',
		'',
		array(
			'SECTION_CODE' => 'user_detail',
			'MENU_CODE' => 'top_menu',
			'USE_UI_TOOLBAR' => 'Y',
			'CONTEXT' => [
				'USER_ID' => $arResult['User']['ID']
			]
		)
	);
}

if (
	isset($arResult["Urls"]["CommonSecurity"])
	&& $arResult["User"]["STATUS"] !== "email"
)
{
	if (
		$arResult["OTP_IS_ENABLED"] === "Y"
		&& ($arResult["IsOwnProfile"] || $USER->CanDoOperation('security_edit_user_otp'))
	)
	{
		UI\Toolbar\Facade\Toolbar::addButton([
			'text' => Loc::getMessage("INTRANET_USER_PROFILE_SECURITY"),
			'color' => UI\Buttons\Color::LIGHT_BORDER,
			'onclick' => new UI\Buttons\JsCode(
				'BX.SidePanel.Instance.open("' . $arResult['Urls']['CommonSecurity'] . '?page=otpConnected"' . ', {width: 1100});'
			),
		]);
	}
	elseif ($arResult["Permissions"]['edit'])
	{
		UI\Toolbar\Facade\Toolbar::addButton([
				'text' => Loc::getMessage("INTRANET_USER_PROFILE_PASSWORDS"),
				'color' => UI\Buttons\Color::LIGHT_BORDER,
				'onclick' => new UI\Buttons\JsCode(
					'BX.SidePanel.Instance.open("' . $arResult['Urls']['CommonSecurity'] . '?page=otpConnected"' . ', {width: 1100});'
				),
		]);
	}
}

if (
	$arResult["IsOwnProfile"]
	&& ($arResult["User"]["SHOW_SONET_ADMIN"])
	&& file_exists($_SERVER["DOCUMENT_ROOT"]."/bitrix/components/bitrix/socialnetwork.admin.set")
)
{
	$APPLICATION->IncludeComponent(
		"bitrix:socialnetwork.admin.set",
		"",
		Array(
			"PROCESS_ONLY" => "Y"
		),
		$component,
		array("HIDE_ICONS" => "Y")
	);
}
?>

<div class="intranet-user-profile" id="intranet-user-profile-wrap">
	<div class="intranet-user-profile-column-left">
		<div class="intranet-user-profile-column-block">
			<div class="intranet-user-profile-rank">
				<?php
				$availableMenuActions = $arResult['ACTIONS_AVAILABILITY'];
				$haveAvailableActions =
					($availableMenuActions['fire'] ?? false) === true
					|| ($availableMenuActions['delete'] ?? false) === true
				;

				if (
					!empty($arResult["User"]["STATUS"])
					&& (
						!(
							$arResult["User"]["STATUS"] === "employee"
							&& ($arResult["IsOwnProfile"] || !$arResult["Permissions"]['edit'])
						)
						|| $arResult["User"]["SHOW_SONET_ADMIN"]
						|| $haveAvailableActions
					)
				)
				{
					$classList = [
						'intranet-user-profile-rank-item',
						'intranet-user-profile-rank-' . $arResult["User"]["STATUS"],
					];
					if ($arResult["Permissions"]['edit'] || $haveAvailableActions)
					{
						$classList[] = 'intranet-user-profile-rank-item-pointer';
					}
					?>
					<div class="<?= implode(' ', $classList) ?>" data-role="user-profile-actions-button" data-testid="intranet-user-profile-actions-button">
						<span>
							<?php
								if ($arResult['User']['STATUS'] === 'integrator' && $isRenamedIntegrator)
								{
									echo mb_strtoupper(Loc::getMessage('INTRANET_USER_PROFILE_integrator_RENAMED'));
								}
								else
								{
									echo mb_strtoupper(
										Loc::getMessage("INTRANET_USER_PROFILE_MSG_1_".$arResult["User"]["STATUS"])
										?? Loc::getMessage("INTRANET_USER_PROFILE_".$arResult["User"]["STATUS"])
									);
								}
							?>
						</span>
						<?php
						if ($arResult["Permissions"]['edit'] || $haveAvailableActions)
						{
							?>
							<span class="intranet-user-profile-rank-item-config"></span>
							<?php
						}
						?>
					</div>
					<?php
				}
				?>
				<?php if($arResult['User']['IS_FIRST_ADMIN'] && $arResult['isFirstAdminConfirmationEnabled']): ?>
					<div id="intranet-user-profile-portal-creator" class="intranet-user-profile-rank-item intranet-user-profile-rank-portal-creator">
						<div class="ui-icon-set --s-crown-1 intranet-user-profile-portal-creator-icon"></div>
					</div>
				<?php endif;?>
			</div>

			<div class="intranet-user-profile-status-info">
				<div class="intranet-user-profile-status intranet-user-profile-status-<?= $arResult["User"]["ONLINE_STATUS"]["STATUS"] ?>">
					<?=mb_strtoupper($arResult["User"]["ONLINE_STATUS"]["STATUS_TEXT"])?>
				</div>
				<div class="intranet-user-profile-last-time">
					<?php
					if ($arResult["User"]["ONLINE_STATUS"]['STATUS'] === 'idle')
					{
						?>
						<?= (
							$arResult["User"]["ONLINE_STATUS"]['LAST_SEEN_TEXT']
								? Loc::getMessage(
									'INTRANET_USER_PROFILE_LAST_SEEN_IDLE_'.($arResult["User"]["PERSONAL_GENDER"] === 'F'? 'F': 'M'),
									[
										'#LAST_SEEN#' => $arResult["User"]["ONLINE_STATUS"]['LAST_SEEN_TEXT'],
									]
								)
								: ''
						) ?>
						<?php
					}
					else
					{
						?>
						<?= (
							$arResult["User"]["ONLINE_STATUS"]['LAST_SEEN_TEXT']
								? Loc::getMessage(
									'INTRANET_USER_PROFILE_LAST_SEEN_'.($arResult["User"]["PERSONAL_GENDER"] === 'F'? 'F': 'M'),
									[
										'#LAST_SEEN#' => $arResult["User"]["ONLINE_STATUS"]['LAST_SEEN_TEXT'],
									]
								)
								: ''
						) ?>
						<?php
					}
					?>
				</div>
			</div><?php

			$classList = [
				'intranet-user-profile-userpic',
				'ui-icon',
				'ui-icon-common-user',
			];
			if ($arResult["IsOwnProfile"] || $arResult["Permissions"]['edit'])
			{
				$classList[] = 'intranet-user-profile-userpic-edit';
			}
			?>
			<div class="<?= implode(' ', $classList) ?>" id="intranet-user-profile-userpic-avatar"></div>

			<?php if (!$arResult["IsOwnProfile"] && !empty($arResult['OTP']['deactivateTitle'])): ?>
			<div class="intranet-user-profile-otp-deactivate-status__wrapper">
				<div class="intranet-user-profile-otp-deactivate__status">
					<i class="ui-icon-set --shield-2-attention intranet-user-profile-otp-deactivate-status__icon"></i>
					<span class="intranet-user-profile-otp-deactivate-status__title"><?= $arResult['OTP']['deactivateTitle'] ?></span>
				</div>
			</div>
			<?php if (!empty($arResult['OTP']['deactivateStatus'])): ?>
			<div class="intranet-user-profile-otp-deactivate-status__description"><?= $arResult['OTP']['deactivateStatus'] ?></div>
			<?php endif; ?>
			<?php endif; ?>

			<?php
			if (!$arResult["IsOwnProfile"] && $arResult["User"]["STATUS"] !== "email")
			{
				?>
				<div class="intranet-user-profile-actions">
					<?php
					if ($arResult["User"]["ACTIVE"] === "N")
					{
						?>
						<a
							class="ui-btn ui-btn-sm ui-btn-light-border ui-btn-round"
							href="javascript:void(0)"
							onclick="if (top.BXIM) { top.BXIM.openHistory(<?=$arResult["User"]['ID']?>); }"
						>
							<?=Loc::getMessage("INTRANET_USER_PROFILE_CHAT_HISTORY")?>
						</a>
						<?php
					}
					else if (isset($arResult["User"]["STATUS"]) && !in_array($arResult["User"]["STATUS"], ['visitor', 'email', 'shop'], true))
					{
						?>
						<a
							class="ui-btn ui-btn-sm ui-btn-light-border ui-btn-round"
							href="javascript:void(0)"
							onclick="if (top.BXIM) { top.BXIM.openMessenger(<?= $arResult["User"]['ID'] ?>); }"
						>
							<?= Loc::getMessage("INTRANET_USER_PROFILE_CHAT") ?>
						</a>
						<?php
						if (!in_array($arResult['User']['EXTERNAL_AUTH_ID'], \Bitrix\Main\UserTable::getExternalUserTypes(), true))
						{
							?>
							<a
								class="ui-btn ui-btn-sm ui-btn-light-border ui-btn-round"
								href="javascript:void(0)"
								onclick="if (top.BXIM) {
									top.BXIM.callTo(<?= $arResult['User']['ID'] ?>);
									if (BX.type.isFunction(BX.UI?.Analytics?.sendData))
									{
										BX.UI.Analytics.sendData({
											tool: 'im',
											category: 'user_profile',
											event: 'click_call_button',
											type: 'private',
											c_section: 'user_profile',
											c_element: 'videocall',
											p5: 'profileId_<?= $arResult['User']['ID'] ?>'
										});
									}
								}"
							>
								<?= Loc::getMessage("INTRANET_USER_PROFILE_VIDEOCALL") ?>
							</a>
							<?php
						}
					}
					?>
				</div>
				<?php
			}

			$APPLICATION->IncludeComponent(
				"bitrix:intranet.absence.user",
				"profile",
				array(
					"ID" => $arResult["User"]['ID'],
				),
				false,
				array("HIDE_ICONS"=>"Y")
			);
			?>
		</div>
		<?php
		if (\Bitrix\Intranet\Internal\Integration\StaffTrack\EmployeeOfficeCard::isAvailable())
		{
			$APPLICATION->IncludeComponent(
				"bitrix:stafftrack.employee.office.card",
				"",
				[
					"USER_ID" => $arResult["User"]["ID"],
					"VIEWER_ID" => $arResult["CurrentUser"]["ID"],
				]
			);
		}

		if ($arResult["IsOwnProfile"] && $arResult["User"]["STATUS"] !== "email")
		{
			?>
			<div class="intranet-user-profile-column-block">
				<?php
				$APPLICATION->IncludeComponent(
					"bitrix:intranet.apps",
					'',
					[
						'USER_ID' => $arResult['User']['ID'],
					]
				);
				?>
			</div>
			<?php
		}

		if (!empty($arResult["DISK_INFO"]))
		{
			?>
			<div class="intranet-user-profile-column-block">
				<div class="intranet-user-profile-apps">
					<div class="intranet-user-profile-desktop-block">
						<?php
						$installationDate = null;
						if (
							isset($arResult["DISK_INFO"]["INSTALLATION_DATE"])
							&& !empty(($arResult["DISK_INFO"]["INSTALLATION_DATE"]))
						)
						{
							$installationDate = $arResult["DISK_INFO"]["INSTALLATION_DATE"];
						}

						if (
							isset($arResult["DISK_INFO"]["SPACE"])
							&& !empty(($arResult["DISK_INFO"]["SPACE"]))
						)
						{
						?>
							<?=Loc::getMessage("INTRANET_USER_PROFILE_DISK_SPACE_MSGVER_1", ['#DATE#' => $installationDate, '#VALUE#' => $arResult["DISK_INFO"]["SPACE"]])?>
						<?php
						}
						else
						{
						?>
							<?=Loc::getMessage("INTRANET_USER_PROFILE_DISK_INSTALLED_MSGVER_2", ['#DATE#' => $installationDate])?>
						<?php
						}
						?>
					</div>
				</div>
			</div>
			<?php
		}

		if (
			!empty($arResult["Gratitudes"])
			&& !$arResult["isExtranetSite"]
			&& !in_array($arResult["User"]["STATUS"], ['email', 'extranet', 'collaber'])
		)
		{
			?><div class="intranet-user-profile-column-block">
				<div class="intranet-user-profile-column-block-title">
					<span class="intranet-user-profile-column-block-title-text"><?=Loc::getMessage('INTRANET_USER_PROFILE_BLOG_GRAT_TITLE')?></span><?php
					if (
						!empty($arResult["Gratitudes"]['URL_ADD'])
						&& (int)$USER->getId() !== (int)$arResult["User"]["ID"]
					)
					{
						?><div  onclick="BX.SidePanel.Instance.open('<?=$arResult['Gratitudes']['URL_ADD']?>', {
							cacheable: false,
							data: {
								entityType: 'gratPost',
								entityId: '<?= (int)$arResult["User"]["ID"] ?>'
							},
							width: 1000
						}); return event.preventDefault();" class="intranet-user-profile-column-block-title-like" data-role="intranet-user-profile-column-block-title-like"><?=Loc::getMessage('INTRANET_USER_PROFILE_BLOG_GRAT_ADD')?></div><?php
					}
				?></div>

				<div id="intranet-user-profile-thanks" class="intranet-user-profile-thanks" data-bx-grat-url="<?=htmlspecialcharsbx($arResult['Gratitudes']['URL_LIST'])?>"><?php
					foreach($arResult['Gratitudes']['BADGES'] as $badge)
					{
						$classList = [
							'intranet-user-profile-thanks-item',
							'intranet-user-profile-thanks-item-' . htmlspecialcharsbx($badge['CODE']),
						];

						?><div
						 class="<?= implode(' ', $classList) ?>"
						 title="<?=htmlspecialcharsbx($badge['NAME'])?>"
						 data-bx-grat-code="<?=htmlspecialcharsbx($badge['CODE'])?>"
						 data-bx-grat-enum="<?= (int)$badge['ID'] ?>"></div><?php
					}
				?></div>

				<div class="intranet-user-profile-thanks-users">
					<div class="intranet-user-profile-thanks-users-wrapper" id="intranet-user-profile-thanks-users-wrapper"></div>
					<div class="intranet-user-profile-thanks-users-loader" id="intranet-user-profile-thanks-users-loader"></div>
					<div class="intranet-user-profile-load-users-link" style="display: none;" id="intranet-user-profile-load-users-link"><?= trim(Loc::getMessage('INTRANET_USER_PROFILE_MORE', ['#NUM#' => ''])) ?></div>
				</div><?php

				if (
					!empty($arResult["Gratitudes"]['URL_ADD'])
					&& (int)$USER->getId() !== (int)$arResult["User"]["ID"]
				)
				{
					?><div class="intranet-user-profile-thanks-info">
						<a href="javascript:void(0);" onclick="BX.SidePanel.Instance.open('<?=$arResult['Gratitudes']['URL_ADD']?>', {
							cacheable: false,
							data: {
								entityType: 'gratPost',
								entityId: '<?= (int)$arResult["User"]["ID"] ?>'
							},
							width: 1000
						}); return event.preventDefault();" class="ui-btn ui-btn-xs ui-btn-light-border ui-btn-round"><?=Loc::getMessage('INTRANET_USER_PROFILE_BLOG_GRAT_ADD')?></a>
					</div><?php
				}
			?></div><?php
		}
	    ?>
	</div>
	<div class="intranet-user-profile-column-right">
		<?php
		//region Ru-zone notification
		$showRuNotification = false;
		if ($arResult['SHOW_FACEBOOK_RESTRICTIONS'])
		{
			array_walk($arResult['FormFields'], function(&$item) use (&$showRuNotification) {
				if (is_array($item) && $item['name'] === 'UF_FACEBOOK')
				{
					$showRuNotification = true;
					$item['title'] = '*'.$item['title'];
				}
			});
		}
		//endregion
		$uiRes = $APPLICATION->IncludeComponent(
			"bitrix:ui.form",
			"",
			array(
				"GUID" => $arResult["FormId"],
				"INITIAL_MODE" => "view",
				"ENTITY_TYPE_NAME" => "USER",
				"ENTITY_ID" => $arResult["User"]["ID"],
				"ENTITY_FIELDS" => $arResult["FormFields"],
				"ENTITY_CONFIG" => $arResult["FormConfig"],
				"ENTITY_DATA" => $arResult["FormData"],
				"ENABLE_SECTION_EDIT" => false,
				"ENABLE_SECTION_CREATION" => false,
				"ENABLE_SECTION_DRAG_DROP" => true,
				"FORCE_DEFAULT_SECTION_NAME" => true,
				"ENABLE_PERSONAL_CONFIGURATION_UPDATE" => $arResult["EnablePersonalConfigurationUpdate"],
				"ENABLE_COMMON_CONFIGURATION_UPDATE" => $arResult["EnableCommonConfigurationUpdate"],
				"ENABLE_SETTINGS_FOR_ALL" => $arResult["EnableSettingsForAll"],
				"READ_ONLY" => !$arResult["Permissions"]['edit'],
				"ENABLE_USER_FIELD_CREATION" => $arResult["EnableUserFieldCreation"],
				"ENABLE_USER_FIELD_MANDATORY_CONTROL" => $arResult["EnableUserFieldMandatoryControl"],
				"USER_FIELD_ENTITY_ID" => $arResult["UserFieldEntityId"],
				"USER_FIELD_PREFIX" => $arResult["UserFieldPrefix"],
				"ENABLE_FIELD_DRAG_DROP" => true,
				"USER_FIELD_CREATE_SIGNATURE" => $arResult["UserFieldCreateSignature"],
				"SERVICE_URL" => POST_FORM_ACTION_URI.'&'.bitrix_sessid_get(),
				"COMPONENT_AJAX_DATA" => array(
					"COMPONENT_NAME" => $this->getComponent()->getName(),
					"ACTION_NAME" => "save",
					"SIGNED_PARAMETERS" => $this->getComponent()->getSignedParameters()
				)
			)
		);
		if (
			$showRuNotification
			&& !$arResult['EnableCommonConfigurationUpdate']
			&& in_array('UF_FACEBOOK', array_column($uiRes['ENTITY_AVAILABLE_FIELDS'], 'name'))
		)
		{
			$showRuNotification = false;
		}

		if ($arResult['SHOW_REGISTRATION_DATA'])
		{
			?>
			<div
				class="intranet-user-profile-container"
				data-testid="intranet-user-profile-registration-data"
			>
				<div class="intranet-user-profile-container-header">
					<div class="intranet-user-profile-container-title"><?= Loc::getMessage('INTRANET_USER_PROFILE_REGISTRATION_DATA_TITLE') ?></div>
				</div>
				<div class="intranet-user-profile-container-body intranet-user-profile-about-wrapper">
					<div
						class="intranet-user-profile-about intranet-user-profile-registration-data --registration-loading"
						id="intranet-user-profile-registration-content"
						aria-busy="true"
					>
						<div class="intranet-user-profile-registration-loader" id="intranet-user-profile-registration-loader"></div>
						<div class="intranet-user-profile-registration-fields">
							<div>
								<div class="intranet-user-profile-container-body-title"><?= Loc::getMessage('INTRANET_USER_PROFILE_REGISTRATION_DATA_EMAIL') ?></div>
								<div id="intranet-user-profile-registration-email"><?= Loc::getMessage('INTRANET_USER_PROFILE_REGISTRATION_DATA_NOT_SET') ?></div>
							</div>
							<div>
								<div class="intranet-user-profile-container-body-title"><?= Loc::getMessage('INTRANET_USER_PROFILE_REGISTRATION_DATA_PHONE') ?></div>
								<div id="intranet-user-profile-registration-phone"><?= Loc::getMessage('INTRANET_USER_PROFILE_REGISTRATION_DATA_NOT_SET') ?></div>
							</div>
						</div>
					</div>
				</div>
			</div>
			<?php
		}

		if ($arResult['IS_ADDITIONAL_BLOCK'])
		{
			foreach ($arResult['ADDITIONAL_BLOCKS'] as $block):
				ob_start();
				$APPLICATION->IncludeComponent(
					$block['COMPONENT_NAME'],
					'',
					$block['COMPONENT_PARAMS'] ?? []
				);
				$content = ob_get_clean();
		?>
			<div class="intranet-user-profile-container">
				<div class="intranet-user-profile-container-header">
					<div class="intranet-user-profile-container-title">
						<?= htmlspecialcharsbx((string)$block['TITLE']) ?>
					</div>
				</div>
				<div class="intranet-user-profile-container-body intranet-user-profile-about-wrapper">
					<?= $content ?>
				</div>
			</div>
		<?php
			endforeach;
		}

		if (!empty($arResult["User"]["SUBORDINATE"]) || !empty($arResult["User"]["MANAGERS"]))
		{
			?>
			<div class="intranet-user-profile-container">
				<div class="intranet-user-profile-container-header">
					<div class="intranet-user-profile-container-title"><?=Loc::getMessage("INTRANET_USER_PROFILE_ADDITIONAL_INFO")?></div>
				</div>

				<?php
				if (!empty($arResult["User"]["SUBORDINATE"]))
				{
					?>
					<div class="intranet-user-profile-container-body">
						<div class="intranet-user-profile-container-body-title">
							<?=Loc::getMessage("INTRANET_USER_PROFILE_FIELD_SUBORDINATE")?>
						</div>
						<div class="intranet-user-profile-grid">
							<?php
							$i = 0;
							foreach ($arResult["User"]["SUBORDINATE"] as $key => $subUser)
							{
								$i++;
								$attributes = (
									$i > 4
										? ' style="display: none" data-role="user-profile-item"'
										: ''
								);
								?>
								<a class="intranet-user-profile-grid-item" href="<?=$subUser["LINK"]?>"
									<?= $attributes ?>
								>
									<div
										class="ui-icon ui-icon-common-user intranet-user-profile-user-avatar">
										<?php
										$style = (
											isset($subUser["PHOTO"]) && !empty($subUser["PHOTO"])
												? 'style="background-image: url(\'' . Uri::urnEncode($subUser["PHOTO"]) . '\');"'
												: ''
										);
										?>
										<i <?= $style ?>></i>
									</div>
									<div class="intranet-user-profile-user-container">
										<div class="intranet-user-profile-user-name"><?=htmlspecialcharsbx($subUser["FULL_NAME"])?></div>
										<div class="intranet-user-profile-user-position"><?=htmlspecialcharsbx($subUser["WORK_POSITION"] ?? '')?></div>
									</div>
								</a>
								<?php
							}
							?>
						</div>
						<?php
						if ($i > 4)
						{
							?>
							<div class="intranet-user-profile-grid-loadmore" id="intranet-user-profile-subordinate-more">
								<?=Loc::getMessage("INTRANET_USER_PROFILE_MORE", array("#NUM#" => "(<span>".($i-4)."</span>)"))?>
							</div>
							<?php
						}
						?>
					</div>
					<?php
				}
				if (!empty($arResult["User"]["MANAGERS"]))
				{
					?>
					<div class="intranet-user-profile-container-body">
						<div class="intranet-user-profile-container-body-title">
							<?=Loc::getMessage("INTRANET_USER_PROFILE_FIELD_MANAGERS")?>
						</div>
						<div class="intranet-user-profile-grid">
							<?php
							$i = 0;
							foreach ($arResult["User"]["MANAGERS"] as $manager)
							{
								$i++;
								$attributes = (
									$i > 4
										? ' style="display: none" data-role="user-profile-item"'
										: ''
								);
								?>
								<a class="intranet-user-profile-grid-item" href="<?=$manager["LINK"]?>"
									<?= $attributes ?>
								>
									<?php
									$style = (
										isset($manager["PHOTO"]) && !empty($manager["PHOTO"])
											? 'style="background-image: url(\'' . Uri::urnEncode($manager["PHOTO"]) . '\');"'
											: ''
									);
									?>
									<div href="<?=$manager["LINK"]?>"
										class="ui-icon ui-icon-common-user intranet-user-profile-user-avatar">
										<i <?= $style ?>></i>
									</div>
									<div class="intranet-user-profile-user-container">
										<div class="intranet-user-profile-user-name"><?=$manager["FULL_NAME"]?></div>
										<div class="intranet-user-profile-user-position"><?=$manager["WORK_POSITION"]?></div>
									</div>
								</a>
								<?php
							}
							?>
						</div>
						<?php
						if ($i > 4)
						{
							?>
							<div class="intranet-user-profile-grid-loadmore" id="intranet-user-profile-manages-more">
								<?=Loc::getMessage("INTRANET_USER_PROFILE_MORE", array("#NUM#" => "(<span>".($i-4)."</span>)"))?>
							</div>
							<?php
						}
						?>
					</div>
					<?php
				}
				?>
			</div>
			<?php
		}

		if (
			!empty($arResult["ProfileBlogPost"])
			&& $arResult["User"]["STATUS"] !== "email"
			&& (
				!empty($arResult["ProfileBlogPost"]["POST_ID"])
				|| $arResult["Permissions"]['edit']
				|| (int)$USER->getId() === (int)$arResult["User"]["ID"]
			)
		)
		{
			$classList = [
				'intranet-user-profile-container',
			];
			if (empty($arResult["ProfileBlogPost"]["POST_ID"]))
			{
				$classList[] = 'intranet-user-profile-container-empty';
			}
			?><div id="intranet-user-profile-post-container" class="<?= implode(' ', $classList) ?>">
				<div class="intranet-user-profile-container-header">
					<div class="intranet-user-profile-container-title"><?=Loc::getMessage("INTRANET_USER_PROFILE_BLOG_POST_TITLE")?></div><?php

					if (
						$arResult["Permissions"]['edit']
						|| (int)$USER->getId() === (int)$arResult["User"]["ID"]
					)
					{
						?><a id="intranet-user-profile-post-edit-link" class="intranet-user-profile-container-edit"><?= Loc::getMessage('INTRANET_USER_PROFILE_BLOG_POST_MODIFY') ?></a><?php
					}

				?></div>
				<div class="intranet-user-profile-container-body intranet-user-profile-about-wrapper">
					<div id="intranet-user-profile-about-wrapper"></div>

					<div id="intranet-user-profile-post-edit-stub" class="intranet-user-profile-about intranet-user-profile-empty-stub intranet-user-profile-about-profile">
						<div class="intranet-user-profile-post-edit-stub-default"><?=Loc::getMessage('INTRANET_USER_PROFILE_BLOG_POST_STUB_TEXT')?></div>
						<a id="intranet-user-profile-post-edit-stub-button" class="ui-btn ui-btn-sm ui-btn-light-border ui-btn-round"><?=Loc::getMessage('INTRANET_USER_PROFILE_BLOG_POST_STUB_BUTTON')?></a>
					</div><?php

					if (
						(
							$arResult["Permissions"]['edit']
							|| (int)$USER->getId() === (int)$arResult["User"]["ID"]
						)
					)
					{
						?><div id="intranet-user-profile-about-form-wrapper" style="display: block;">
							<form action="" id="<?=htmlspecialcharsbx($arResult["ProfileBlogPost"]["formParams"]["FORM_ID"])?>" name="<?=htmlspecialcharsbx($arResult["ProfileBlogPost"]["formParams"]["FORM_ID"])?>" method="POST" enctype="multipart/form-data" target="_self" class="profile-post-form">
								<?= bitrix_sessid_post() ?>
								<?php
								$APPLICATION->IncludeComponent(
									"bitrix:main.post.form",
									".default",
									$arResult["ProfileBlogPost"]["formParams"],
									false,
									[
										"HIDE_ICONS" => "Y"
									]
								);?>
								<input type="hidden" name="cuid" id="upload-cid" value="" />
							</form>
						</div><?php
					}

					?><div class="intranet-user-profile-about-loader" id="intranet-user-profile-about-loader"></div>
				</div>
			</div>
			<?php
		}

		if (
			$arResult["CurrentUser"]["STATUS"] !== 'extranet'
			&& $arResult["CurrentUser"]["STATUS"] !== 'collaber'
			&& !empty($arResult["Tags"])
			&& (
				!empty($arResult["Tags"]["COUNT"])
				|| $arResult["Permissions"]['edit']
				|| (int)$USER->getId() === (int)$arResult["User"]["ID"]
			)
			&& !in_array($arResult["User"]["STATUS"], [ 'extranet', 'email', 'invited', 'collaber' ])
		)
		{
			?><div id="intranet-user-profile-tags-container" class="intranet-user-profile-container<?=(empty($arResult["Tags"]["COUNT"]) ? ' intranet-user-profile-container-empty' : '')?>">
				<div class="intranet-user-profile-container-header">
					<div class="intranet-user-profile-container-title"><?=Loc::getMessage('INTRANET_USER_PROFILE_TAGS_TITLE')?></div><?php

					if (
						$arResult["Permissions"]['edit']
						|| (int)$USER->getId() === (int)$arResult["User"]["ID"]
					)
					{
						?><div id="intranet-user-profile-add-tags" class="intranet-user-profile-container-edit"><?=Loc::getMessage('INTRANET_USER_PROFILE_TAGS_MODIFY')?></div><?php
					}

				?></div>
				<div class="intranet-user-profile-container-body intranet-user-profile-tags-wrapper"><?php

					if (
						$arResult["Permissions"]['edit']
						|| (int)$USER->getId() === (int)$arResult["User"]["ID"]
					)
					{
						?><div id="intranet-user-profile-tags-input" class="intranet-user-profile-tags-area"></div><?php
					}

					?><div class="intranet-user-profile-tags" id="intranet-user-profile-tags"></div>

					<div id="intranet-user-profile-interests-stub" class="intranet-user-profile-about intranet-user-profile-empty-stub intranet-user-profile-about-interests">
						<div class="intranet-user-profile-post-edit-stub-default"><?=Loc::getMessage('INTRANET_USER_PROFILE_INTERESTS_STUB_TEXT')?></div>
						<a id="intranet-user-profile-interests-stub-button" class="ui-btn ui-btn-sm ui-btn-light-border ui-btn-round"><?=Loc::getMessage('INTRANET_USER_PROFILE_INTERESTS_STUB_BUTTON_2')?></a>
					</div>

					<div class="intranet-user-profile-thanks-users-loader" id="intranet-user-profile-tags-loader"></div>
				</div>
			</div><?php
		}
		if ($showRuNotification === true)
		{
			?>
				<div id="show-ru-meta-notification" class="intranet-user-profile-container" style="display: none;">
						<div class="intranet-user-profile-container-body-title">
							<?=Loc::getMessage("INTRANET_USER_PROFILE_FACEBOOK_RESTRICTIONS_META_RU")?>
						</div>
				</div>
			<?php
		}
		?>
	</div>
</div>
<div class="intranet-user-profile-bottom-controls">
	<?php
	if ($arResult["IsOwnProfile"])
	{
		?>
		<a class="ui-btn ui-btn-sm ui-btn-light-border ui-btn-themes" onclick="BX.Intranet.Bitrix24.ThemePicker.Singleton.showDialog()">
			<?=Loc::getMessage("INTRANET_USER_PROFILE_THEME")?>
		</a>
		<?php
	}
	?>
</div>
<?php

$moveRightsConfirmText = '';

if ($arResult["adminRightsRestricted"])
{
	$moveRightsConfirmText = Loc::getMessage("INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_CONFIRM");
	$moveRightsConfirmText.= "<br/><br/><span style='color: #acb1b7'>".Loc::getMessage("INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_CONFIRM_PROMO", array(
		"#LINK_START#" => "<a href=\"javascript:void(0)\" 
			onclick=\"top.BX.UI.InfoHelper.show('limit_admin_quantity_restriction')\"	
		>",
		"#LINK_END#" => "</a>"
	))."</span>";
	$issetTfTariff = \Bitrix\Main\Loader::includeModule("bitrix24") && in_array(CBitrix24::getLicensePrefix(), array('ru', 'kz', 'by', 'ua'));
	?>
	<div style="display: none">
		<div id="adminRestrContent" >
			<?php
			if (isset($arResult["IS_COMPANY_TARIFF"]) && $arResult["IS_COMPANY_TARIFF"])
			{
				?>
				<div style="padding-bottom: 20px;"><?=Loc::getMessage("INTRANET_USER_PROFILE_RIGHTS_RESTR_COMPANY_TEXT")?></div>
				<?php
			}
			else
			{
				?>
				<div style='font-size: 20px; padding-bottom: 20px;'><?=Loc::getMessage("INTRANET_USER_PROFILE_RIGHTS_RESTR_TEXT1")?></div>
				<div style='padding-bottom: 20px;'><?=Loc::getMessage("INTRANET_USER_PROFILE_RIGHTS_RESTR_TEXT2")?></div>
				<table width='100%'>
					<tr align='center' style='font-weight: bold'>
						<td><?=Loc::getMessage("INTRANET_USER_PROFILE_TARIFF_PROJECT")?></td>
						<?php
						if ($issetTfTariff)
						{
							?>
							<td><?=Loc::getMessage("INTRANET_USER_PROFILE_TARIFF_TF")?></td>
							<?php
						}
						?>
						<td><?=Loc::getMessage("INTRANET_USER_PROFILE_TARIFF_TEAM")?></td>
						<td><?=Loc::getMessage("INTRANET_USER_PROFILE_TARIFF_COMPANY")?></td>
					</tr>
					<tr align='center'>
						<td>1</td>
						<?php
						if ($issetTfTariff)
						{
							?>
							<td>2</td>
							<?php
						}
						?>
						<td>5</td>
						<td><?=Loc::getMessage("INTRANET_USER_PROFILE_UNLIM")?></td>
					</tr>
				</table>
				<!--<br>
				<div>
					<a href='javascript:void' onclick='BX.Helper.show("redirect=detail&code=5869717");'><?=Loc::getMessage("INTRANET_USER_PROFILE_RIGHTS_RESTR_MORE")?></a>
				</div>-->
				<?php
			}
			?>
		</div>
	</div>
	<?php
}
?>

<script>
	BX.message({
		"INTRANET_USER_PROFILE_REINVITE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_REINVITE")) ?>",
		"INTRANET_USER_PROFILE_DELETE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_DELETE")) ?>",
		"INTRANET_USER_PROFILE_FIRE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_FIRE")) ?>",
		"INTRANET_USER_PROFILE_MOVE_TO_INTRANET_MSGVER_1" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_MOVE_TO_INTRANET_MSGVER_1")) ?>",
		"INTRANET_USER_PROFILE_HIRE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_HIRE")) ?>",
		"INTRANET_USER_PROFILE_ADMIN_MODE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_ADMIN_MODE")) ?>",
		"INTRANET_USER_PROFILE_QUIT_ADMIN_MODE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_QUIT_ADMIN_MODE")) ?>",
		"INTRANET_USER_PROFILE_SET_ADMIN_RIGHTS" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_SET_ADMIN_RIGHTS")) ?>",
		"INTRANET_USER_PROFILE_REMOVE_ADMIN_RIGHTS" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_REMOVE_ADMIN_RIGHTS")) ?>",
		"INTRANET_USER_PROFILE_SYNCHRONIZE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_SYNCHRONIZE")) ?>",
		"INTRANET_USER_PROFILE_DELETE_CONFIRM" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_DELETE_CONFIRM")) ?>",
		"INTRANET_USER_PROFILE_HIRE_CONFIRM" : "<?= CUtil::JSEscape(
			Loc::getMessage($arResult['User']['IS_EXTRANET'] ? 'INTRANET_USER_PROFILE_HIRE_CONFIRM_EXTRANET' : 'INTRANET_USER_PROFILE_HIRE_CONFIRM')
		) ?>",
		"INTRANET_USER_PROFILE_YES" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_YES")) ?>",
		"INTRANET_USER_PROFILE_YES_FIRE":"<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_YES_FIRE")) ?>",
		"INTRANET_USER_PROFILE_FIRE_POPUP_TITLE": "<?= CUtil::JSEscape(
			Loc::getMessage($arResult['User']['IS_EXTRANET'] ? 'INTRANET_USER_PROFILE_FIRE_POPUP_TITLE_EXTRANET' : 'INTRANET_USER_PROFILE_FIRE_POPUP_TITLE')
		) ?>",
		"INTRANET_USER_PROFILE_NO" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_NO")) ?>",
		"INTRANET_USER_PROFILE_MOVE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_MOVE")) ?>",
		"INTRANET_USER_PROFILE_CLOSE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_CLOSE")) ?>",
		"INTRANET_USER_PROFILE_SAVE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_SAVE")) ?>",
		"INTRANET_USER_PROFILE_MOVE_TO_INTRANET_TITLE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_MOVE_TO_INTRANET_TITLE")) ?>",
		"INTRANET_USER_PROFILE_REINVITE_SUCCESS" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_REINVITE_SUCCESS")) ?>",
		"INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_TITLE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_TITLE")) ?>",
		"INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_DESCRIPTION_MSGVER_1" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_DESCRIPTION_MSGVER_1", [
			'[helpdesklink]' => '<a href="javascript:top.BX.Helper.show(\'redirect=detail&code=20682986\');">',
			'[/helpdesklink]' => '</a>'
		])) ?>",
		"INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_HINT": "<?= CUtil::JSEscape(Loc::getMessage($isRenamedIntegrator ? 'INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_HINT_RENAMED' : 'INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_HINT')) ?>",
		"INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_NOTE": "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_NOTE")) ?>",
		"INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_WARNING": "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_WARNING")) ?>",
		"INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_LINK": "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_SECURITY_CONFIRM_LINK")) ?>",
		"INTRANET_USER_PROFILE_CONFIRM_YES_MSGVER_1" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_CONFIRM_YES_MSGVER_1")) ?>",
		"INTRANET_USER_PROFILE_CONFIRM_YES_INTEGRATOR" : "<?= CUtil::JSEscape(Loc::getMessage($isRenamedIntegrator ? 'INTRANET_USER_PROFILE_CONFIRM_YES_INTEGRATOR_RENAMED' : 'INTRANET_USER_PROFILE_CONFIRM_YES_INTEGRATOR')) ?>",
		"INTRANET_USER_PROFILE_CONFIRM_NO_MSGVER_1" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_CONFIRM_NO_MSGVER_1")) ?>",
		"INTRANET_USER_PROFILE_PHOTO_DELETE_CONFIRM" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_PHOTO_DELETE_CONFIRM")) ?>",
		"INTRANET_USER_PROFILE_MOVE_ADMIN_RIGHTS_CONFIRM" : "<?= CUtil::JSEscape($moveRightsConfirmText) ?>",
		"INTRANET_USER_PROFILE_FIELD_NAME" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_FIELD_NAME")) ?>",
		"INTRANET_USER_PROFILE_FIELD_LAST_NAME" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_FIELD_LAST_NAME")) ?>",
		"INTRANET_USER_PROFILE_FIELD_SECOND_NAME" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_FIELD_SECOND_NAME")) ?>",
		"INTRANET_USER_PROFILE_TAGS_POPUP_ADD" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_TAGS_POPUP_ADD")) ?>",
		"INTRANET_USER_PROFILE_CONFIRM_PASSWORD" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_CONFIRM_PASSWORD")) ?>",
		"INTRANET_USER_PROFILE_TAGS_POPUP_TITLE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_TAGS_POPUP_TITLE")) ?>",
		"INTRANET_USER_PROFILE_TAGS_POPUP_SEARCH_TITLE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_TAGS_POPUP_SEARCH_TITLE")) ?>",
		"INTRANET_USER_PROFILE_TAGS_POPUP_HINT_3" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_TAGS_POPUP_HINT_3")) ?>",
		"INTRANET_USER_PROFILE_TAGS_POPUP_HINT_2" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_TAGS_POPUP_HINT_2")) ?>",
		"INTRANET_USER_FIILDS_SETTINGS" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_FIILDS_SETTINGS")) ?>",
		"INTRANET_USER_PROFILE_SET_INEGRATOR_RIGHTS" : "<?= CUtil::JSEscape(Loc::getMessage($isRenamedIntegrator ? 'INTRANET_USER_PROFILE_SET_INEGRATOR_RIGHTS_RENAMED' : 'INTRANET_USER_PROFILE_SET_INEGRATOR_RIGHTS')) ?>",
		"INTRANET_USER_PROFILE_FIRE_INVITED_USER" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_FIRE_INVITED_USER")) ?>",
		"INTRANET_USER_PROFILE_SET_INTEGRATOR_RIGHTS_CONFIRM" : "<?= CUtil::JSEscape(
			Loc::getMessage($isRenamedIntegrator ? 'INTRANET_USER_PROFILE_SET_INTEGRATOR_RIGHTS_CONFIRM_RENAMED' : 'INTRANET_USER_PROFILE_SET_INTEGRATOR_RIGHTS_CONFIRM', [
				"#NAME#" => "<b>".htmlspecialcharsbx($arResult["User"]["FULL_NAME"])."</b>",
				"#LINK_START#" => "<a href=\"javascript:void(0)\" onclick='top.BX.Helper.show(\"redirect=detail&code=7725333\");'>",
				"#LINK_END#" => "</a>"
			])
		) ?>",
		"INTRANET_USER_PROFILE_ACTION_CONFIRM" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_ACTION_CONFIRM")) ?>",
		"INTRANET_USERPROFILE_ACTION_REFUSE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USERPROFILE_ACTION_REFUSE")) ?>",
		"INTRANET_USER_PROFILE_INTEGRATOR_ERROR_NOT_PARTNER_CLOSE" : "<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_INTEGRATOR_ERROR_NOT_PARTNER_CLOSE")) ?>",
		"INTRANET_USER_PROFILE_INTEGRATOR_ERROR_NOT_PARTNER" : "<?= CUtil::JSEscape(
				Loc::getMessage($isRenamedIntegrator ? 'INTRANET_USER_PROFILE_INTEGRATOR_ERROR_NOT_PARTNER_RENAMED' : 'INTRANET_USER_PROFILE_INTEGRATOR_ERROR_NOT_PARTNER', [
						'#PARTNER_URL#' => $arResult['PARTNER_URL'] ?? '',
				])
		) ?>",
		'INTRANET_USER_PROFILE_AVATAR_CAMERA' : '<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_AVATAR_CAMERA")) ?>',
		'INTRANET_USER_PROFILE_AVATAR_LOAD' : '<?= CUtil::JSEscape(Loc::getMessage('INTRANET_USER_PROFILE_AVATAR_LOAD')) ?>',
		'INTRANET_USER_PROFILE_AVATAR_MASK' : '<?= CUtil::JSEscape(Loc::getMessage('INTRANET_USER_PROFILE_AVATAR_MASK')) ?>',
		'INTRANET_USER_PROFILE_FIRST_ADMIN_REQUEST_SENT': '<?= CUtil::JSEscape(
			Loc::getMessage(
				'INTRANET_USER_PROFILE_FIRST_ADMIN_REQUEST_SENT',
				[
					'[br]' => '<br>',
					'#NAME#' => htmlspecialcharsbx($arResult['User']['FULL_NAME']),
				]
			)
		) ?>',
		'INTRANET_USER_PROFILE_PORTAL_CREATOR_POPUP': "<?= CUtil::JSEscape(
			Loc::getMessage("INTRANET_USER_PROFILE_PORTAL_CREATOR_POPUP",
				[
					'[span]' => '<span class="intranet-user-profile-portal-creator-popup-link">',
					'[/span]' => '</span>',
				],
			),
		) ?>",
		'INTRANET_USER_PROFILE_LEGACY_OTP_ALLOW' : '<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_LEGACY_OTP_ALLOW")) ?>',
		'INTRANET_USER_PROFILE_LEGACY_OTP_DISALLOW' : '<?= CUtil::JSEscape(Loc::getMessage("INTRANET_USER_PROFILE_LEGACY_OTP_DISALLOW")) ?>'
	})

	new BX.Intranet.UserProfile.Manager({
		signedParameters: '<?=$this->getComponent()->getSignedParameters()?>',
		componentName: '<?=$this->getComponent()->getName() ?>',
		canEditProfile: '<?=$arResult["Permissions"]['edit'] ? "Y" : "N"?>',
		badgesData: <?= (CUtil::phpToJSObject(!empty($arResult['Gratitudes']['BADGES']) ? $arResult['Gratitudes']['BADGES'] : [])) ?>,
		gratPostListPageSize: <?= (int)$arParams['GRAT_POST_LIST_PAGE_SIZE'] ?>,
		currentUserId: <?= (int)$arResult["CurrentUser"]["ID"] ?>,
		currentUserName: '<?= \CUtil::JSEscape($arResult["CurrentUser"]["FORMATTED_NAME"])?>',
		userId: <?= (int)$arResult["User"]["ID"] ?>,
		userStatus: <?= CUtil::PhpToJSObject($arResult["User"]["STATUS"]) ?>,
		isCollaber: "<?=($arResult["User"]["IS_COLLABER"] ?? null) ? "Y" : "N"?>",
		userFullName: <?= CUtil::PhpToJSObject($arResult["User"]["FULL_NAME"]) ?>,
		userPhoto: <?= CUtil::PhpToJSObject($arResult["User"]["PHOTO"]) ?>,
		isIntegratorUser: '<?=($arResult["User"]['IS_INTEGRATOR'] ?? null) ? "Y" : "N"?>',
		isOwnProfile: '<?=$arResult["IsOwnProfile"] ? "Y" : "N"?>',
		urls: <?= CUtil::PhpToJSObject($arResult["Urls"]) ?>,
		isSessionAdmin: "<?=($arResult["User"]["IS_SESSION_ADMIN"] ?? null) ? "Y" : "N"?>",
		showSonetAdmin: "<?=$arResult["User"]["SHOW_SONET_ADMIN"] ? "Y" : "N"?>",
		isExtranetUser: "<?=$arResult["User"]["IS_EXTRANET"] ? "Y" : "N"?>",
		isVisitor: '<?= ($arResult['User']['IS_VISITOR'] ?? null) ? 'Y' : 'N' ?>',
		isCurrentUserIntegrator: "<?=$arResult["IS_CURRENT_USER_INTEGRATOR"] ? "Y" : "N"?>",
		languageId: "<?=LANGUAGE_ID?>",
		siteId: "<?=SITE_ID?>",
		isCloud: "<?=$arResult["isCloud"] ? "Y" : "N"?>",
		isRusCloud: "<?= (isset($arResult["isRusCloud"]) && $arResult["isRusCloud"]) ? "Y" : "N"?>",
		adminRightsRestricted: "<?=$arResult["adminRightsRestricted"] ? "Y" : "N"?>",
		delegateAdminRightsRestricted: "<?=$arResult["delegateAdminRightsRestricted"] ? "Y" : "N"?>",
		isFireUserEnabled: "<?=$arResult["isFireUserEnabled"] ? "Y" : "N"?>",
		profilePostData: {
			formId: '<?= (!empty($arResult["ProfileBlogPost"]["formParams"]) ? CUtil::JSEscape($arResult["ProfileBlogPost"]["formParams"]["FORM_ID"]) : '') ?>',
			lheId: '<?= (!empty($arResult["ProfileBlogPost"]["formParams"]) ? CUtil::JSEscape($arResult["ProfileBlogPost"]["formParams"]["LHE"]["id"]) : '') ?>'
		},
		personalMobile: '<?= \CUtil::JSEscape($arResult["User"]["PERSONAL_MOBILE"] ?? '') ?>',
		personalPhoto: '<?= \CUtil::JSEscape($arResult["User"]["PERSONAL_PHOTO"] ?? '') ?>',
		photo: '<?= \CUtil::JSEscape($arResult["User"]["PHOTO"] ?? '')  ?>',
		gridId: '<?='INTRANET_USER_GRID_'.SITE_ID?>',
		isCurrentUserAdmin: '<?=$arResult["IS_CURRENT_USER_ADMIN"] ? "Y" : "N"?>',
		voximplantEnablePhones: <?=CUtil::PhpToJSObject($arResult["User"]["VOXIMPLANT_ENABLE_PHONES"])?>,
		userpicUploadAttribute: <?= \Bitrix\Main\Web\Json::encode(UI\Avatar\Mask\Helper::getHTMLAttribute($arResult["User"]["PERSONAL_PHOTO"])) ?>,
		actionsAvailability: <?= \Bitrix\Main\Web\Json::encode($arResult['ACTIONS_AVAILABILITY']) ?>,
		rootDepartment: <?= \Bitrix\Main\Web\Json::encode($arResult['ROOT_DEPARTMENT']) ?>,
		isUserFirstAdmin: <?= Json::encode($arResult['User']['IS_FIRST_ADMIN']) ?>,
		workPosition: '<?= ($arResult["IsOwnProfile"] || $arResult["Permissions"]['edit']) ? \CUtil::JSEscape($arResult["User"]["WORK_POSITION"] ?? '') : '' ?>',
		otp: <?= \CUtil::PhpToJSObject($arResult["OTP"] ?? []) ?>,
		isFirstAdminConfirmationEnabled: <?= Json::encode($arResult['isFirstAdminConfirmationEnabled']) ?>,
	});
</script>

<script>
	(function() {
		var likes = document.querySelectorAll('[data-role="intranet-user-profile-column-block-title-like"]');

		for (var i = 0; i < likes.length; i++)
		{
			likes[i].addEventListener('click', function() {
				this.classList.add('intranet-user-profile-column-block-title-like-animate');

				this.addEventListener('animationend', function() {
					this.classList.remove('intranet-user-profile-column-block-title-like-animate');
				})
			}, false);
		}
	})();
</script>
