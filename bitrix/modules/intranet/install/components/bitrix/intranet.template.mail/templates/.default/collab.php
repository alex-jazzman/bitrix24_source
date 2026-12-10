<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Intranet\Internal\Integration\Ui\CopilotService;
use Bitrix\Intranet\Portal;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;

$logoUrl = Portal::getInstance()->getSettings()->getDefaultLogo();
$canInsertUserData = !Loader::includeModule('bitrix24') || !\CBitrix24::isLicenseNeverPayed();
$copilotName = CopilotService::getName();
?>

<!DOCTYPE html>
<html lang="en">
<head>
	<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<meta name="color-scheme" content="light only">
	<meta name="supported-color-schemes" content="light only">
	<style>
		:root {
			color-scheme: light only;
		}
		body {
			margin: 0;
			padding: 0;
			min-height: 100%;
			height: 100%;
			width: 100%;
			background-color: #ffffff;
		}
		.email-container {
			width: 100%;
			max-width: 600px;
			margin: 0 auto;
		}
		.email-block {
			margin-bottom: 24px;
			padding: 20px;
		}
		.bg-container img {
			display: block;
			max-width: 100%;
			height: auto;
		}
		.intranet-email-btn-collab {
			background-color:#3F62E8!important;
			color:#ffffff!important;
		}
		@media (prefers-color-scheme: dark) {
			.intranet-email-btn-collab {
				background-color:#3F62E8!important;
				color:#ffffff!important;
			}
		}
		@media (prefers-color-scheme: dark) {
			u + .body .intranet-email-btn-collab {
				background-color:#3F62E8!important;
				color:#ffffff!important;
			}
		}
	</style>
	<style>
		@media only screen and (max-width: 480px) {
			.intranet-email-link {
				margin-right: 2%!important;
			}
			.intranet-email-mobile-block {
				padding-top: 20px!important;
				padding-right: 20px!important;
				padding-bottom: 20px!important;
				padding-left: 20px!important;
			}
		}
	</style>
</head>
<body class="body">
<table class="bg-container" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#0b4fdf" style="padding-top: 0; padding-right: 10px; padding-bottom: 0; padding-left: 10px; width: 100%; border-radius: 10px; background-color: #0b4fdf; background-image: url(<?=$this->getFolder()?>/images/collab/orion-bg.jpg); background-size: cover;">
	<tr>
		<td align="center">
			<!--[if mso]>
			<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td>
			<![endif]-->
			<table class="email-container" role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 600px; margin: 0 auto;">
				<tr>
					<td align="center" style="padding-top: 34px; padding-bottom: 34px;">
						<img src="<?=$arResult["LOGO"]?>" alt="logo" width="100" height="20" style="display: block; margin-top: 0; margin-right: auto; margin-bottom: 0; margin-left: auto; width: 100px; height: 20px; border: 0;">
					</td>
				</tr>
				<tr>
					<td class="email-block intranet-email-mobile-block" bgcolor="#f8fafb" style="padding-top: 40px; padding-right: 36px; padding-bottom: 40px; padding-left: 36px; border-radius: 10px; background-color: #f8fafb; color: #333333; font-family: sans-serif;">
						<?php if ($canInsertUserData): ?>
						<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 40px;">
							<tr>
								<?php if (!empty($arResult["USER_PHOTO"])):?>
								<td valign="middle" style="padding-right: 11px;">
									<img src="<?=$arResult["USER_PHOTO"]?>" alt="user" width="42" height="42" style="display: block; width: 42px; height: 42px; border: 0; border-radius: 50%; background-color: #eee;">
								</td>
								<?php endif;?>
								<td valign="middle" style="color: #333333;">
									<div style="font-size: 15px;"><?=htmlspecialcharsbx($arResult["USER_NAME"])?></div>
									<?php if ($arResult['isNewProjectsAvailable']): ?>
										<div style="font-size: 14px;">
											<?=Loc::getMessage("INTRANET_INVITATION_PROJECT_INVITE_YOU")?>
										</div>
									<?php else: ?>
										<div style="font-size: 14px;">
											<?=Loc::getMessage("INTRANET_INVITATION_COLLAB_INVITE_YOU")?>
										</div>
									<?php endif;?>
								</td>
							</tr>
						</table>
						<?php endif; ?>
						<div style="margin-bottom: 15px; font-size: 36px; font-weight: 700; line-height: 41px;">
							<?php if ($arResult['isNewProjectsAvailable']): ?>
								<?=
									$canInsertUserData
										? htmlspecialcharsbx($arParams['FIELDS']['COLLAB_NAME'])
										: Loc::getMessage("INTRANET_INVITATION_PROJECT_TITLE");
								?>
							<?php else: ?>
								<?=
									$canInsertUserData
										? htmlspecialcharsbx($arParams['FIELDS']['COLLAB_NAME'])
										: Loc::getMessage("INTRANET_INVITATION_COLLAB_TITLE");
								?>
							<?php endif;?>
						</div>
						<table role="presentation" width="226" cellpadding="0" cellspacing="0" border="0" style="width: 226px; margin-bottom: 40px;">
							<tr>
								<td width="226" height="46" align="center" valign="middle" bgcolor="#3F62E8" style="width: 226px; height: 46px; border-radius: 10px; background-color: #3F62E8;">
									<a href="<?=$arParams["LINK"]?>"
									   class="intranet-email-btn-collab"
									   style="background-color:#3F62E8!important;border-radius:10px;color:#ffffff;display:inline-block;font-family:sans-serif;font-size:16px;line-height:46px;text-align:center;text-decoration:none;width:226px;-webkit-text-size-adjust:none;"
									>
										<?=Loc::getMessage("INTRANET_INVITATION_COLLAB_JOIN_BTN")?>
									</a>
								</td>
							</tr>
						</table>
						<div style="font-size: 16px; line-height: 18px;">
							<?php if ($arResult['isNewProjectsAvailable']): ?>
								<?=
									$canInsertUserData
										? Loc::getMessage(
										"INTRANET_INVITATION_PROJECT_JOIN_US",
										["#COLLAB_NAME#" => htmlspecialcharsbx($arParams['FIELDS']['COLLAB_NAME'])]
									)
										: Loc::getMessage('INTRANET_INVITATION_PROJECT_JOIN_US_WITHOUT_NAME')
								?>
							<?php else: ?>
								<?=
									$canInsertUserData
										? Loc::getMessage(
											"INTRANET_INVITATION_COLLAB_JOIN_US",
											["#COLLAB_NAME#" => htmlspecialcharsbx($arParams['FIELDS']['COLLAB_NAME'])]
										)
										: Loc::getMessage('INTRANET_INVITATION_COLLAB_JOIN_US_WITHOUT_NAME')
								?>
							<?php endif;?>
						</div>
					</td>
				</tr>
				<tr>
					<td height="24" style="height: 24px; font-size: 0; line-height: 0;">&nbsp;</td>
				</tr>
				<tr>
					<td class="email-block intranet-email-mobile-block" bgcolor="#f1f4f6" align="center" style="padding-top: 30px; padding-right: 36px; padding-bottom: 20px; padding-left: 36px; border-radius: 10px; background-color: #f1f4f6; color: #333333; font-family: sans-serif; text-align: center;">
						<!--[if mso]>
						<table role="presentation" width="528" cellpadding="0" cellspacing="0" border="0"><tr><td width="176" valign="top" align="center">
						<![endif]-->
								<div style="display: inline-block; margin-right: 5px; margin-bottom: 10px; max-width: 156px; font-size: 12px; text-align: center; color: #333333;">
									<img src="<?=$this->getFolder()?>/images/collab/email-icon-1.png" alt="icon" width="120" height="80" style="display: block; margin-top: 0; margin-left: auto; margin-bottom: 16px; margin-right: auto; width: 120px; max-width: 100%; height: auto; border: 0;">
									<?php if ($arResult['isNewProjectsAvailable']): ?>
										<div style="line-height: 16px">
											<?=Loc::getMessage("INTRANET_INVITATION_PROJECT_SECTION_IM")?>
										</div>
									<?php else: ?>
										<div style="line-height: 16px">
											<?=Loc::getMessage("INTRANET_INVITATION_COLLAB_SECTION_IM")?>
										</div>
									<?php endif;?>
								</div>
						<!--[if mso]></td><td width="176" valign="top" align="center"><![endif]-->
								<div style="display: inline-block; margin-right: 5px; margin-bottom: 10px; max-width: 156px; font-size: 12px; text-align: center; color: #333333;">
									<img src="<?=$this->getFolder()?>/images/collab/email-icon-2.png" alt="icon" width="120" height="80" style="display: block; margin-top: 0; margin-left: auto; margin-bottom: 16px; margin-right: auto; width: 120px; max-width: 100%; height: auto; border: 0;">
									<div style="line-height: 16px"><?=Loc::getMessage("INTRANET_INVITATION_COLLAB_SECTION_PEOPLE")?></div>
								</div>
						<!--[if mso]></td><td width="176" valign="top" align="center"><![endif]-->
								<div style="display: inline-block; margin-bottom: 10px; max-width: 156px; font-size: 12px; text-align: center; color: #333333;">
									<img src="<?=$this->getFolder()?>/images/collab/email-icon-3.png" alt="icon" width="120" height="80" style="display: block; margin-top: 0; margin-left: auto; margin-bottom: 16px; margin-right: auto; width: 120px; max-width: 100%; height: auto; border: 0;">
									<div style="line-height: 16px"><?=Loc::getMessage("INTRANET_INVITATION_COLLAB_SECTION_FEATURES")?></div>
								</div>
						<!--[if mso]></td></tr></table><![endif]-->
					</td>
				</tr>
				<tr>
					<td height="24" style="height: 24px; font-size: 0; line-height: 0;">&nbsp;</td>
				</tr>
				<tr>
					<td class="email-block intranet-email-mobile-block" bgcolor="#f1f4f6" style="padding-top: 30px; padding-right: 36px; padding-bottom: 30px; padding-left: 36px; border-radius: 10px; background-color: #f1f4f6; color: #333333; font-family: sans-serif;">
						<div style="margin-bottom: 10px; font-size: 16px; color:#333333; text-align: center; line-height: 16px;"><?=Loc::getMessage("INTRANET_INVITATION_COLLAB_FOOTER_TITLE")?></div>
						<div style="text-align: center;">
							<a href="<?=$arResult["FOOTER_LINK"]['COLLAB']?>" style="display: inline-block; margin-right: 9%; font-size: 11px; color:#333333; text-decoration: underline; text-align: left;" class="intranet-email-link"><?=Loc::getMessage("INTRANET_INVITATION_COLLAB_LINK_COLLAB_NAME")?></a>
							<a href="<?=$arResult["FOOTER_LINK"]['IM']?>" style="display: inline-block; margin-right: 9%; font-size: 11px; color:#333333; text-decoration: underline; text-align: left;" class="intranet-email-link"><?=Loc::getMessage("INTRANET_INVITATION_COLLAB_LINK_IM_NAME")?></a>
							<a href="<?=$arResult["FOOTER_LINK"]['TASKS']?>" style="display: inline-block; margin-right: 9%; font-size: 11px; color:#333333; text-decoration: underline; text-align: left;" class="intranet-email-link"><?=Loc::getMessage("INTRANET_INVITATION_COLLAB_LINK_TASKS_NAME")?></a>
							<a href="<?=$arResult["FOOTER_LINK"]['CRM']?>" style="display: inline-block; margin-right: 9%; font-size: 11px; color:#333333; text-decoration: underline; text-align: left;" class="intranet-email-link"><?=Loc::getMessage("INTRANET_INVITATION_COLLAB_LINK_CRM_NAME")?></a>
							<a href="<?=$arResult["FOOTER_LINK"]['WF']?>" style="display: inline-block; font-size: 11px; color:#333333; text-decoration: underline; text-align: left;" class="intranet-email-link"><?=Loc::getMessage($arResult["FOOTER_LINK"]['LAST_PHRASE'], ['#COPILOT_NAME#' => $copilotName])?></a>
						</div>
					</td>
				</tr>
				<tr>
					<td height="24" style="height: 24px; font-size: 0; line-height: 0;">&nbsp;</td>
				</tr>
			</table>
			<!--[if mso]>
			</td></tr></table>
			<![endif]-->
		</td>
	</tr>
</table>
</body>
</html>
