<?

use Bitrix\Main\Loader;
use Bitrix\Mobile\Push\ScheduleCompatibility;
use Bitrix\Pull\PushTable;

if (!Defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

$data = ["status" => "failed"];


/**
 * @var $DB CDatabase
 * @var $USER CUser
 */


if ($_REQUEST["mobile_action"] == "removeToken")
{
	Loader::includeModule("pull");
	$token = $_REQUEST["device_token"];
	$tokenData = PushTable::getList([
		"select" => ["ID"],
		"filter" => ["=DEVICE_TOKEN" => $token]
	])->fetch();

	if ($tokenData)
	{
		PushTable::delete($tokenData["ID"]);
		$data["register_token"] = "removed";
		$data["status"] = "success";
	}
	else
	{
		$data["register_token"] = "unknown";
	}
}
elseif ($_REQUEST["mobile_action"] == "save_device_token")
{
	if (!empty($_REQUEST["device_token"]) || !empty($_REQUEST["device_token_voip"]))
	{

		$uuid = $_REQUEST["uuid"];
		$data = array(
			"register_token" => "fail",
			"user_id" => $USER->GetID()
		);

		if (CModule::IncludeModule("pull"))
		{
			$timeZoneContext = (new ScheduleCompatibility())->normalizeTimeZoneContext(
				$_REQUEST["timeZoneId"] ?? null,
				$_REQUEST["timeZoneOffsetMinutes"] ?? null,
			);
			$voipType = $_REQUEST["device_type"] === \CPushDescription::TYPE_APPLE && isset($_REQUEST["device_token_voip"])
				? \CPushDescription::TYPE_APPLE_VOIP
				: null;
			$tokenVoip = $_REQUEST["device_token_voip"] ?? null;
			$token = $_REQUEST["device_token"] ?? null;
			$tokenData = PushTable::getList([
				"select" => ["ID"],
				"filter" => ["=DEVICE_ID" => $uuid]
			])->fetch();
			$baseAppId = "Bitrix24";
			if( \Bitrix\Main\Config\Option::get('mobile', 'ru_app_enable', 'N') == 'Y')
			{
				$baseAppId = $_REQUEST["app_id"] ?? $baseAppId;
			}

			$appId = $baseAppId . (CMobile::$isDev ? "_bxdev" : "");
			$fields = array(
				"USER_ID" => $USER->GetID(),
				"DEVICE_NAME" => $_REQUEST["device_name"],
				"DEVICE_TYPE" => $_REQUEST["device_type"],
				"DEVICE_ID" => $_REQUEST["uuid"],
				"DATE_AUTH" => ConvertTimeStamp(microtime(true), "FULL"),
				"APP_ID" => $appId,
				...$timeZoneContext,
			);

			if ($voipType != null)
			{
				$fields["VOIP_TOKEN"] = $tokenVoip;
				$fields["VOIP_TYPE"] = $voipType;
				$data["token"] = $tokenVoip;
				$data["type"] = $voipType;
			}
			else
			{
				$fields["DEVICE_TOKEN"] = $token;
				$data["token"] = $token;
				$data["type"] = $voipType;
			}

			if (!empty($tokenData["ID"]))
			{
				$writeResult = PushTable::update($tokenData["ID"], $fields);
				$res = $writeResult->isSuccess();
				if ($res)
				{
					$data["register_token"] = "updated";
				}
			}
			else
			{
				$writeResult = PushTable::add($fields);
				$res = $writeResult->isSuccess();
				if ($res)
				{
					$data["register_token"] = "created";
				}
			}
			if ($res && array_key_exists('TIME_ZONE_ID', $timeZoneContext))
			{
				$data["time_zone_status"] = $timeZoneContext["TIME_ZONE_ID"] === null ? "cleared" : "stored";
			}
		}
	}
}

return $data;
