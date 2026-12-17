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
$hit = CHit::GetByID($ID);

$APPLICATION->SetTitle(GetMessage('STAT_TITLE'));

require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_popup_admin.php'
?>
<table class="edit-table" cellspacing="0" cellpadding="0" border="0"><tr><td>
<table cellspacing="0" cellpadding="0" border="0" class="internal">
	<?php if ($arRes = $hit->Fetch()) :
		$view = [];
		foreach ($arRes as $fieldName => $fieldValue)
		{
			$view[$fieldName] = is_array($fieldValue) ? $fieldValue : htmlspecialcharsEx($fieldValue);
		}
		?>
	<tr>
		<td valign="top" nowrap>ID:</td>
		<td>
			<?php echo $view['ID']?><?php
			if (intval($view['STOP_LIST_ID']) > 0) :
			?>&nbsp;[&nbsp;<a target="_blank" href="stoplist_list.php?lang=<?=LANGUAGE_ID?>&amp;find_id=<?=intval($view['STOP_LIST_ID'])?>&amp;find_id_exact_match=Y&amp;set_filter=Y"><span class="stat_attention"><b><?=GetMessage('STAT_STOPED')?></b></span></a>&nbsp;]<?php
			endif;
			?>
		</td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_SESSION_ID')?></td>
		<td>
			<a target="_blank" href="session_list.php?lang=<?=LANGUAGE_ID?>&amp;find_id=<?php echo $view['SESSION_ID']?>&amp;find_id_exact_match=Y&amp;set_filter=Y"><?php echo $view['SESSION_ID']?></a>
		</td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_TIME')?></td>
		<td><?php echo $view['DATE_HIT']?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_REFERER')?></td>
		<td><?php echo StatAdminListFormatURL($arRes['URL_FROM'], [
			'new_window' => true,
			'chars_per_line' => 40,
			'line_delimiter' => '<wbr>',
			'kill_sessid' => $STAT_RIGHT < 'W',
		])?>&nbsp;</td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_PAGE')?></td>
		<td><?php if ($view['SITE_ID'] <> ''):
			?>[<a title="<?=GetMessage('STAT_SITE')?>" href="/bitrix/admin/site_edit.php?LID=<?=$view['SITE_ID']?>&amp;lang=<?=LANGUAGE_ID?>"><?=$view['SITE_ID']?></a>]&nbsp;<?php endif;?><?php echo StatAdminListFormatURL($arRes['URL'], [
				'new_window' => true,
				'attention' => $view['URL_404'] == 'Y',
				'chars_per_line' => 40,
				'line_delimiter' => '<wbr>',
				'kill_sessid' => $STAT_RIGHT < 'W',
			])?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_USER')?></td>
		<td><?php
			if ($view['USER_ID'] > 0) :
				echo '[<a target="_blank" title="' . GetMessage('STAT_EDIT_USER') . '" href="user_edit.php?lang=' . LANG . '&amp;ID=' . $view['USER_ID'] . '">' . $view['USER_ID'] . '</a>] (' . $view['LOGIN'] . ') ' . $view['USER_NAME'];
				echo ($view['USER_AUTH'] != 'Y') ? '<span class="stat_notauth"> ' . GetMessage('STAT_NOT_AUTH') . '</span>' : '';
			else :
				echo '<font class="tablebodytext">' . GetMessage('STAT_NOT_REGISTERED') . '';
			endif;
			?>&nbsp;<?php echo ($view['NEW_GUEST'] == 'Y') ? '<font class="newguest">' . GetMessage('STAT_NEW_GUEST') . '&nbsp;' : '<span class="stat_oldguest">' . GetMessage('STAT_OLD_GUEST') . '</span>&nbsp;';
			echo '[<a title="' . GetMessage('STAT_VIEW_SESSION_LIST') . '" target="_blank" href="session_list.php?lang=' . LANG . '&amp;find_guest_id=' . $view['GUEST_ID'] . '&amp;find_guest_id_exact_match=Y&amp;set_filter=Y">' . $view['GUEST_ID'] . '</a>]';
			?>
		</td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_IP')?></td>
		<td>
			<?php $arr = explode('.', $view['IP']) ?><?=GetWhoisLink($view['IP'])?>&nbsp;[<a target="_blank" title="<?php echo GetMessage('STAT_ADD_TO_STOPLIST_TITLE')?>" href="stoplist_edit.php?lang=<?=LANGUAGE_ID?>&amp;net1=<?php echo $arr[0]?>&amp;net2=<?php echo $arr[1]?>&amp;net3=<?php echo $arr[2]?>&amp;net4=<?php echo $arr[3]?>"><?php echo GetMessage('STAT_STOP')?></a>]
		</td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_COUNTRY')?></td>
		<td><?php
			if ($view['COUNTRY_ID'] <> ''):
			?><?php echo '[' . $view['COUNTRY_ID'] . '] ' . $view['COUNTRY_NAME']?><?php
			endif;
			?>
		</td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_CITY')?></td>
		<td>	<?php if ($view['CITY_ID'] <> ''):?>
				<?php echo '[' . $view['CITY_ID'] . '] ' . $view['CITY_NAME']?>
			<?php else:?>
				&nbsp;
			<?php endif;?>
		</td>
	</tr>
	<tr>
		<td nowrap><?php echo GetMessage('STAT_REGION')?>:</td>
		<td>&nbsp;<?php echo $view['REGION_NAME']?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_USER_AGENT')?></td>
		<td><?php echo $view['USER_AGENT']?></td>
	</tr>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_METHOD')?></td>
		<td><?php echo $view['METHOD']?></td>
	</tr>
	<?php if ($USER->IsAdmin()):?>
	<tr>
		<td valign="top" nowrap><?php echo GetMessage('STAT_COOKIES')?></td>
		<td>
			<?php if ($view['COOKIES']):?>
				<div style="overflow:auto;"><?php echo str_replace("\n", '<br>', htmlspecialcharsEx(urldecode($view['COOKIES'])))?></div>
			<?php else:?>
				&nbsp;
			<?php endif?>
		</td>
	</tr>
	<?php endif?>
	<?php else:?>
	<tr>
		<td><?php echo GetMessage('STAT_NOT_FOUND')?></td>
	</tr>
	<?php endif?>
</table></td></tr></table>
<input type="button" onClick="window.close()" value="<?php echo GetMessage('STAT_CLOSE')?>">

<?php require $_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/epilog_popup_admin.php';
