<?php
require_once $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_admin_before.php';
/** @var CMain $APPLICATION */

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
$session = CSession::GetByID($ID);

$APPLICATION->SetTitle(GetMessage('STAT_TITLE'));
require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_popup_admin.php'
?>
<table class="edit-table" cellspacing="0" cellpadding="0" border="0"><tr><td>
<table cellspacing="0" cellpadding="0" border="0" class="internal">
	<?php if ($arRes = $session->Fetch()) :
		$view = [];
		foreach ($arRes as $fieldName => $fieldValue)
		{
			$view[$fieldName] = is_array($fieldValue) ? $fieldValue : htmlspecialcharsEx($fieldValue);
		}
		?>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_ID')?></td>
		<td width="100%"><?php
			if ($_SESSION['SESS_SESSION_ID'] == $view['ID']) :
				echo '<span class="stat_attention">' . $view['ID'] . '</span>';
			else :
				echo $view['ID'];
			endif;
			?><?php

			if (intval($view['STOP_LIST_ID']) > 0) :
			?>&nbsp;[&nbsp;<a target="_blank" href="stoplist_list.php?lang=<?=LANGUAGE_ID?>&find_id=<?=intval($view['STOP_LIST_ID'])?>&find_id_exact_match=Y&set_filter=Y"><b><?=GetMessage('STAT_STOPED')?></b></a>&nbsp]<?php
			endif;
			?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_NUM_PAGES')?></td>
		<td>&nbsp;<a target="_blank" title="<?php echo GetMessage('STAT_VIEW_HITS_LIST_2')?>" href="hit_list.php?lang=<?=LANGUAGE_ID?>&find_session_id=<?php echo $view['ID']?>&find_session_id_exact_match=Y&set_filter=Y&rand=<?php echo rand()?>"><?php echo $view['HITS']?></a></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_DATE_FIRST')?></td>
		<td nowrap>&nbsp;<?=$view['DATE_FIRST']?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_DATE_LAST')?></td>
		<td nowrap>&nbsp;<?=$view['DATE_LAST']?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_TIME')?></td>
		<td nowrap>&nbsp;<?php
			$hours = intval($view['SESSION_TIME'] / 3600);
			if ($hours > 0) :
				echo $hours . '&nbsp;' . GetMessage('STAT_HOUR') . '&nbsp;';
				$view['SESSION_TIME'] = $view['SESSION_TIME'] - $hours * 3600;
			endif;
			echo intval($view['SESSION_TIME'] / 60) . '&nbsp;' . GetMessage('STAT_MIN');
			echo ($view['SESSION_TIME'] % 60) . '&nbsp;' . GetMessage('STAT_SEC');
			?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_USER')?></td>
		<td>&nbsp;<?php
			if ($view['USER_ID'] > 0) :
				echo '[<a target="_blank" title="' . GetMessage('STAT_EDIT_USER') . '" href="user_edit.php?lang=' . LANG . '&ID=' . $view['USER_ID'] . '">' . $view['USER_ID'] . '</a>] (' . $view['LOGIN'] . ') ' . $view['USER_NAME'];
				echo ($view['USER_AUTH'] != 'Y') ? '&nbsp;<span class="stat_notauth">' . GetMessage('STAT_NOT_AUTH') . '</span>' : '';
			else :
				echo '' . GetMessage('STAT_NOT_REGISTERED') . '';
			endif;
			?>&nbsp;<?php
			echo '[<a target="_blank" title="' . GetMessage('STAT_VIEW_HITS_LIST_1') . '" href="hit_list.php?lang=' . LANG . '&find_guest_id=' . $view['GUEST_ID'] . '&find_guest_id_exact_match=Y&set_filter=Y">' . $view['GUEST_ID'] . '</a>]&nbsp;';

			echo ($view['NEW_GUEST'] == 'Y') ? '<span class="stat_newguest">' . GetMessage('STAT_NEW_GUEST') . '</span>' : '<span class="stat_oldguest">' . GetMessage('STAT_OLD_GUEST') . '</span>';

			?>&nbsp;</td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_IP_FIRST')?></td>
		<td>&nbsp;<?php $arr = explode('.', $view['IP_FIRST']) ?><?=GetWhoisLink($view['IP_FIRST'])?>&nbsp;[<a target="_blank" title="<?php echo GetMessage('STAT_ADD_TO_STOPLIST_TITLE')?>" href="stoplist_edit.php?lang=<?=LANGUAGE_ID?>&amp;net1=<?php echo $arr[0]?>&amp;net2=<?php echo $arr[1]?>&amp;net3=<?php echo $arr[2]?>&amp;net4=<?php echo $arr[3]?>"><?php echo GetMessage('STAT_STOP')?></a>]</td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_IP_LAST')?></td>
		<td>&nbsp;<?php $arr = explode('.', $view['IP_LAST']) ?><?=GetWhoisLink($view['IP_LAST'])?>&nbsp;[<a target="_blank" title="<?php echo GetMessage('STAT_ADD_TO_STOPLIST_TITLE')?>" href="stoplist_edit.php?lang=<?=LANGUAGE_ID?>&amp;net1=<?php echo $arr[0]?>&amp;net2=<?php echo $arr[1]?>&amp;net3=<?php echo $arr[2]?>&amp;net4=<?php echo $arr[3]?>"><?php echo GetMessage('STAT_STOP')?></a>]</td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_COUNTRY')?>:</td>
		<td>&nbsp;<?php
			if ($view['COUNTRY_ID'] <> ''):
			?><?php echo '[' . $view['COUNTRY_ID'] . '] ' . $view['COUNTRY_NAME']?><?php
			endif;
			?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_REGION')?>:</td>
		<td>&nbsp;<?php echo $view['REGION_NAME']?></td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_CITY')?>:</td>
		<td>&nbsp;<?php
			if ($view['CITY_ID'] <> ''):
			?><?php echo '[' . $view['CITY_ID'] . '] ' . $view['CITY_NAME']?><?php
			endif;
			?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_REFERER')?></td>
		<td>&nbsp;<?php echo StatAdminListFormatURL($arRes['URL_FROM'], [
			'new_window' => true,
			'chars_per_line' => 40,
			'line_delimiter' => '<wbr>',
			'kill_sessid' => $STAT_RIGHT < 'W',
		])?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_URL_TO')?></td>
		<td><?php if ($view['FIRST_SITE_ID'] <> ''):
		?>[<a title="<?=GetMessage('STAT_SITE')?>" href="/bitrix/admin/site_edit.php?LID=<?=$view['FIRST_SITE_ID']?>&lang=<?=LANGUAGE_ID?>"><?=$view['FIRST_SITE_ID']?></a>]&nbsp;<?php endif;?>&nbsp;<?php echo StatAdminListFormatURL($arRes['URL_TO'], [
			'new_window' => true,
			'attention' => $view['URL_TO_404'] == 'Y',
			'chars_per_line' => 40,
			'line_delimiter' => '<wbr>',
			'kill_sessid' => $STAT_RIGHT < 'W',
		])?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_LAST_PAGE')?></td>
		<td><?php if ($view['LAST_SITE_ID'] <> ''):
		?>[<a title="<?=GetMessage('STAT_SITE')?>" href="/bitrix/admin/site_edit.php?LID=<?=$view['LAST_SITE_ID']?>&lang=<?=LANGUAGE_ID?>"><?=$view['LAST_SITE_ID']?></a>]&nbsp;<?php endif;?>&nbsp;<?php echo StatAdminListFormatURL($arRes['URL_LAST'], [
			'new_window' => true,
			'attention' => $view['URL_LAST_404'] == 'Y',
			'chars_per_line' => 40,
			'line_delimiter' => '<wbr>',
			'kill_sessid' => $STAT_RIGHT < 'W',
		])?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_ADV')?></td>
		<td>&nbsp;<?php if (intval($view['ADV_ID']) > 0) :
			?><a href="adv_list.php?lang=<?=LANGUAGE_ID?>&find_id_exact_match=Y&find_id=<?php echo $view['ADV_ID']?>&set_filter=Y"><?php echo $view['ADV_ID']?></a><?php if ($view['ADV_BACK'] == 'Y')
			{
				echo '*';
			}?>&nbsp;(<?php
			echo $view['REFERER1'] . ' / ' . $view['REFERER2'] . ' / ' . $view['REFERER3'];
			?>)<?php
			endif;
			?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_USER_AGENT')?></td>
		<td valign="top">&nbsp;<?php echo $view['USER_AGENT']?></td>
	<?php else : ?>
	<tr>
		<td><?php echo GetMessage('STAT_NOT_FOUND')?></td>
	</tr>
	<?php endif; ?>
</table></td></tr></table>
<input type="button" onClick="window.close()" value="<?php echo GetMessage('STAT_CLOSE')?>">
<?php require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_popup_admin.php';
