<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */
/** @var CUser $USER */

require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/statistic/prolog.php';
/** @var \Bitrix\Main\HttpRequest $request */
/** @var CAdminMessage|null $message */

$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}

IncludeModuleLangFile(__FILE__);

$ID = intval($request->get('ID'));
$guest = CGuest::GetByID($ID);

$APPLICATION->SetTitle(GetMessage('STAT_TITLE'));
require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_popup_admin.php';
?>
<table class="edit-table" cellspacing="0" cellpadding="0" border="0"><tr><td>
<table cellspacing="0" cellpadding="0" border="0" class="internal">
	<?php if ($arGuest = $guest->Fetch()) :
		$view = [];
		foreach ($arGuest as $fieldName => $fieldValue)
		{
			$view[$fieldName] = is_array($fieldValue) ? $fieldValue : htmlspecialcharsEx($fieldValue);
		}
		?>
	<tr>
		<td valign="top" nowrap>ID:</td>
		<td valign="top" width="100%">&nbsp;<span title="<?php echo ($view['ID'] == $_SESSION['SESS_GUEST_ID']) ? GetMessage('STAT_CURRENT_GUEST') : ''?>"><span class="<?php echo ($view['ID'] == $_SESSION['SESS_GUEST_ID']) ? 'stat_attention' : ''?>"><?php echo $view['ID']?></span></span>&nbsp;</td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_SESSIONS')?></td>
		<td valign="top">&nbsp;<a target="_blank" title="<?php echo GetMessage('STAT_VIEW_SESSIONS_LIST')?>" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_guest_id=<?php echo $view['ID']?>&amp;find_guest_id_exact_match=Y&amp;set_filter=Y"><?php echo $view['SESSIONS']?></a>&nbsp;<span class="<?php echo ($view['SESSIONS'] > 1) ? 'stat_oldguest' : 'stat_newguest'?>"><?php echo ($view['SESSIONS'] > 1) ? GetMessage('STAT_OLD_GUEST') : GetMessage('STAT_NEW_GUEST')?></span></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_EVENTS')?></td>
		<td valign="top">&nbsp;<a target="_blank" title="<?php echo GetMessage('STAT_VIEW_EVENTS_LIST')?>" href="event_list.php?lang=<?=LANGUAGE_ID?>&find_guest_id=<?php echo $view['ID']?>&find_guest_id_exact_match=Y&set_filter=Y"><?php echo $view['C_EVENTS']?></a></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_HITS')?></td>
		<td valign="top">&nbsp;<a target="_blank" title="<?php echo GetMessage('STAT_VIEW_HITS_LIST')?>" href="hit_list.php?lang=<?=LANGUAGE_ID?>&find_guest_id=<?php echo $view['ID']?>&find_guest_id_exact_match=Y&set_filter=Y"><?php echo $view['HITS']?></a></td>
	</tr>
	<tr class="heading">
		<td colspan="2" align="center"><?php echo GetMessage('STAT_FIRST_ENTER')?></td>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_DATE')?></td>
		<td valign="top">&nbsp;<?php echo $view['FIRST_DATE']?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_SESSION_ID')?></td>
		<td valign="top">&nbsp;<a target="_blank" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_id=<?php echo $view['FIRST_SESSION_ID']?>&amp;find_id_exact_match=Y&amp;set_filter=Y"><?php echo $view['FIRST_SESSION_ID']?></a></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_HITS')?></td>
		<td valign="top">&nbsp;<a target="_blank" href="hit_list.php?lang=<?=LANGUAGE_ID?>&amp;find_session_id=<?php echo $view['FIRST_SESSION_ID']?>&amp;find_session_id_exact_match=Y&amp;set_filter=Y"><?php echo $view['FSESSION_HITS']?></a></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_TIME')?></td>
		<td valign="top" nowrap>&nbsp;<?php
			$view['FSESSION_TIME'] = intval($view['FSESSION_TIME']);
			$hours = intval($view['FSESSION_TIME'] / 3600);
			if ($hours > 0) :
				echo $hours . '&nbsp;' . GetMessage('STAT_HOUR') . '&nbsp;';
				$view['FSESSION_TIME'] = $view['FSESSION_TIME'] - $hours * 3600;
			endif;
			echo intval($view['FSESSION_TIME'] / 60) . '&nbsp;' . GetMessage('STAT_MIN') . '&nbsp;';
			echo ($view['FSESSION_TIME'] % 60) . '&nbsp;' . GetMessage('STAT_SEC');
			?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_FROM')?></td>
		<td valign="top">&nbsp;<?php echo StatAdminListFormatURL($arGuest['FIRST_URL_FROM'], [
			'new_window' => true,
			'chars_per_line' => 40,
			'line_delimiter' => '<wbr>',
			'kill_sessid' => $STAT_RIGHT < 'W',
		])?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_TO')?></td>
		<td valign="top"><?php if ($view['FIRST_SITE_ID'] <> ''):
?>[<a title="<?=GetMessage('STAT_SITE')?>" href="/bitrix/admin/site_edit.php?LID=<?=$view['FIRST_SITE_ID']?>&lang=<?=LANGUAGE_ID?>"><?=$view['FIRST_SITE_ID']?></a>]&nbsp;<?php endif;?>&nbsp;<?php echo StatAdminListFormatURL($arGuest['FIRST_URL_TO'], [
	'new_window' => true,
	'attention' => $view['FIRST_URL_TO_404'] == 'Y',
	'chars_per_line' => 40,
	'line_delimiter' => '<wbr>',
	'kill_sessid' => $STAT_RIGHT < 'W',
])?></td>
	</tr>
	<?php if (intval($view['FIRST_ADV_ID']) > 0) : ?>
	<tr>
		<td valign="top"><?php echo GetMessage('STAT_ADV')?></td>
		<td valign="top">&nbsp;<a target="_blank" href="adv_list.php?lang=<?=LANGUAGE_ID?>&amp;find_id=<?php echo $view['FIRST_ADV_ID']?>&amp;find_id_exact_match=Y&amp;set_filter=Y"><?php echo $view['FIRST_ADV_ID']?></a> (<a target="_blank" title="<?php echo GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_1')?>" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_referer1=<?php echo $view['FIRST_REFERER1']?>&amp;find_referer12_exact_match=Y&amp;set_filter=Y"><?php echo $view['FIRST_REFERER1']?></a> / <a target="_blank" title="<?php echo GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_2')?>" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_referer2=<?php echo $view['FIRST_REFERER2']?>&amp;find_referer12_exact_match=Y&amp;set_filter=Y"><?php echo $view['FIRST_REFERER2']?></a> / <a target="_blank" title="<?php echo GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_3')?>" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_referer3=<?php echo $view['FIRST_REFERER3']?>&amp;find_referer3_exact_match=Y&amp;set_filter=Y"><?php echo $view['FIRST_REFERER3']?></a> )</td>
	</tr>
	<?php endif; ?>
	<tr class="heading">
		<td colspan="2" align="center"><?php echo GetMessage('STAT_LAST_ENTER')?></td>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_DATE')?></td>
		<td valign="top">&nbsp;<?php echo $view['LAST_DATE']?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_SESSION_ID')?></td>
		<td valign="top"><a target="_blank" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_id=<?php echo $view['LAST_SESSION_ID']?>&amp;find_id_exact_match=Y&amp;set_filter=Y"><?php echo $view['LAST_SESSION_ID']?></a></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_HITS')?></td>
		<td valign="top">&nbsp;<a target="_blank" href="hit_list.php?lang=<?=LANGUAGE_ID?>&amp;find_session_id=<?php echo $view['LAST_SESSION_ID']?>&amp;find_session_id_exact_match=Y&amp;set_filter=Y"><?php echo $view['LSESSION_HITS']?></a></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_TIME')?></td>
		<td valign="top" nowrap>&nbsp;<?php
			$view['LSESSION_TIME'] = intval($view['LSESSION_TIME']);
			$hours = intval($view['LSESSION_TIME'] / 3600);
			if ($hours > 0) :
				echo $hours . '&nbsp;' . GetMessage('STAT_HOUR') . '&nbsp;';
				$view['LSESSION_TIME'] = $view['LSESSION_TIME'] - $hours * 3600;
			endif;
			echo intval($view['LSESSION_TIME'] / 60) . '&nbsp;' . GetMessage('STAT_MIN') . '&nbsp;';
			echo ($view['LSESSION_TIME'] % 60) . '&nbsp;' . GetMessage('STAT_SEC');
			?></td>
	</tr>
	<?php if (intval($view['LAST_USER_ID']) > 0) : ?>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_USER')?></td>
		<td valign="top">[<a target="_blank" title="<?php echo GetMessage('STAT_EDIT_USER')?>" href="user_edit.php?lang=<?=LANGUAGE_ID?>&amp;ID=<?php echo $view['LAST_USER_ID']?>"><?php echo $view['LAST_USER_ID']?></a>]&nbsp;(<?php echo $view['LOGIN']?>)&nbsp;<?php echo $view['USER_NAME']?><?php echo ($view['LAST_USER_AUTH'] != 'Y') ? '&nbsp;<span class="stat_notauth">' . GetMessage('STAT_NOT_AUTH') . '</span>' : '';?></td>
	</tr>
	<?php endif; ?>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_LAST_PAGE')?></td>
		<td valign="top"><?php if ($view['LAST_SITE_ID'] <> ''):
			?>[<a title="<?=GetMessage('STAT_SITE')?>" href="/bitrix/admin/site_edit.php?LID=<?=$view['LAST_SITE_ID']?>&amp;lang=<?=LANGUAGE_ID?>"><?=$view['LAST_SITE_ID']?></a>]&nbsp;<?php endif;?>&nbsp;<?php echo StatAdminListFormatURL($arGuest['LAST_URL_LAST'], [
				'new_window' => true,
				'attention' => $view['LAST_URL_LAST_404'] == 'Y',
				'chars_per_line' => 40,
				'line_delimiter' => '<wbr>',
				'kill_sessid' => $STAT_RIGHT < 'W',
			])?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_IP')?></td>
		<td>&nbsp;<?php $arr = explode('.', $view['LAST_IP']) ?><?=GetWhoisLink($view['LAST_IP'])?>&nbsp;[<a target="_blank" title="<?php echo GetMessage('STAT_ADD_TO_STOPLIST_TITLE')?>" href="stoplist_edit.php?lang=<?=LANGUAGE_ID?>&amp;net1=<?php echo $arr[0]?>&amp;net2=<?php echo $arr[1]?>&amp;net3=<?php echo $arr[2]?>&amp;net4=<?php echo $arr[3]?>"><?php echo GetMessage('STAT_STOP')?></a>]&nbsp;(<?php echo @gethostbyaddr($view['LAST_IP'])?>)</td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_REGION')?>:</td>
		<td>&nbsp;<?php echo $view['REGION_NAME']?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_COUNTRY')?>:</td>
		<td>&nbsp;<?php
		if ($view['LAST_COUNTRY_ID'] <> '') :
		?><?php echo '[' . $view['LAST_COUNTRY_ID'] . '] ' . $view['COUNTRY_NAME']?><?php
		endif;
		?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_CITY')?>:</td>
		<td>
			<?php if ($view['LAST_CITY_INFO'] <> ''):?>
				<table cellpadding="1" cellspacing="1" border="0">
				<?php
				$obCity = new CCity($arGuest['LAST_CITY_INFO']);
				$arCity = $obCity->GetFullInfo();
				foreach ($arCity as $FIELD_ID => $arField):?>
					<tr><td><?php echo $arField['TITLE']?>:</td><td>&nbsp;<?php echo $arField['VALUE']?></td></tr>
				<?php endforeach?>
				</table>
			<?php elseif ($view['LAST_CITY_ID'] <> ''):?>
				<?php echo '[' . $view['LAST_CITY_ID'] . '] ' . $view['CITY_NAME']?>
			<?php endif;?>
			&nbsp;
		</td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_USER_AGENT')?></td>
		<td valign="top">&nbsp;<?php echo $view['LAST_USER_AGENT']?></td>
	</tr>
	<?php if (intval($view['LAST_ADV_ID']) > 0) : ?>
	<tr>
		<td valign="top"><?php echo GetMessage('STAT_ADV')?></td>
		<td valign="top">&nbsp;<a target="_blank" href="adv_list.php?lang=<?=LANGUAGE_ID?>&amp;find_id=<?php echo $view['LAST_ADV_ID']?>&amp;find_id_exact_match=Y&amp;set_filter=Y"><?php echo $view['LAST_ADV_ID']?></a><?php if ($view['LAST_ADV_BACK'] == 'Y')
		{
			echo '<font class="star">*';
		}?> (<a target="_blank" title="<?php echo GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_1')?>" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_referer1=<?php echo $view['LAST_REFERER1']?>&amp;find_referer12_exact_match=Y&amp;set_filter=Y"><?php echo $view['LAST_REFERER1']?></a> / <a target="_blank" title="<?php echo GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_2')?>" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_referer2=<?php echo $view['LAST_REFERER2']?>&amp;find_referer12_exact_match=Y&amp;set_filter=Y"><?php echo $view['LAST_REFERER2']?></a> / <a target="_blank" title="<?php echo GetMessage('STAT_VIEW_SESSIONS_LIST_BY_REF_3')?>" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_referer3=<?php echo $view['LAST_REFERER3']?>&amp;find_referer3_exact_match=Y&amp;set_filter=Y"><?php echo $view['LAST_REFERER3']?></a> )</td>
	</tr>
	<?php endif; ?>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_LANGUAGE')?></td>
		<td valign="top">&nbsp;<?php echo htmlspecialcharsEx(urldecode($view['LAST_LANGUAGE']))?></td>
	</tr>
	<?php if ($USER->IsAdmin()):?>
	<tr>
		<td valign="top" nowrap>
			<?php echo GetMessage('STAT_COOKIE')?></td>
		<td>
			<?php if ($view['LAST_COOKIE']):?>
				<div style="overflow:auto;"><?php echo str_replace("\n", '<br>', htmlspecialcharsEx(urldecode($view['LAST_COOKIE'])))?></div>
			<?php else:?>
				&nbsp;
			<?php endif?>
		</td>
	</tr>
	<?php endif?>

	<?php else : ?>
	<tr>
		<td>
			<?php echo GetMessage('STAT_NOT_FOUND')?></td>
	</tr>
	<?php endif; ?>
</table></td></tr></table>
<?php echo BeginNote(), '* - ', GetMessage('STAT_ADV_BACK'), EndNote();?>
<input type="button" onClick="window.close()" value="<?php echo GetMessage('STAT_CLOSE')?>">
<?php require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_popup_admin.php';
