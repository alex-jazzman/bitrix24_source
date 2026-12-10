<?php

use Bitrix\Main\Loader;
use Bitrix\Mobile\Integration\Vote\VotedUserListProvider;

define("PUBLIC_AJAX_MODE", true);
define("NO_KEEP_STATISTIC", "Y");
define("NO_AGENT_STATISTIC", "Y");
define("NO_AGENT_CHECK", true);
define("DisableEventsCheck", true);

require($_SERVER["DOCUMENT_ROOT"] . "/bitrix/modules/main/include/prolog_before.php");

$request = \Bitrix\Main\Context::getCurrent()->getRequest();

$voters = [];
if (check_bitrix_sessid() && Loader::includeModule("mobile"))
{
	$sign = $request->get("sign");

	$voters = (new VotedUserListProvider())->getVoters(
		is_string($sign) ? $sign : "",
		(int)$request->get("iNumPage")
	);
}

if (!function_exists("AddTableData"))
{
	function AddTableData($source = array(), $data = array(), $data_name = "", $dataID = false)
	{
		if ($dataID === false)
			$dataID = 'data' . rand(1, 100000);

		$source['data'][$dataID] = $data;

		$source['names'][$dataID] = (string) $data_name;

		return ($source);
	}
}

$data = (empty($voters) ? array() : AddTableData(array(), $voters, "voting.current", "voters"));

$APPLICATION->RestartBuffer();

header('Content-Type: application/json; charset=' . LANG_CHARSET);
header('X-Content-Type-Options: nosniff');
echo json_encode($data);
CMain::FinalActions();
die();
