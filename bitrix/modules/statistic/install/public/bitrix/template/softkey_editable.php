<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var CMain $APPLICATION */
/** @var CDatabase $DB */

$STAT_RIGHT = $APPLICATION->GetGroupRight('statistic');
if ($STAT_RIGHT == 'D')
{
	$APPLICATION->AuthForm(GetMessage('ACCESS_DENIED'));
}

/***************************************************************************
Convertation of the standard Softkey CSV file to the
CSV file format of the Statistics module.
***************************************************************************/

/*
	Input parameters:
	INPUT_CSV_FILE - path to the source file
	OUTPUT_CSV_FILE - path to the resulting file
*/
/** @var string $INPUT_CSV_FILE */
/** @var string $OUTPUT_CSV_FILE */
$SEPARATOR = ','; // CSV separator

function CleanUpCsv(&$item)
{
	$item = trim(trim($item), '"');
}

function PrepareQuotes(&$item)
{
	$item = '"' . str_replace('"', '""', $item) . '"';
}

if ($fp_in = fopen($INPUT_CSV_FILE, 'rb'))
{
	$upload_dir = $_SERVER['DOCUMENT_ROOT'] . '/' . COption::GetOptionString('main', 'upload_dir', '/upload/') . '/statistic';
	if (mb_substr($OUTPUT_CSV_FILE, 0, mb_strlen($upload_dir)) == $upload_dir && $fp_out = fopen($OUTPUT_CSV_FILE, 'wb'))
	{
		$arrS = [];
		$i = 0; // counter of the read valuable lines
		$j = 0; // counter of the written to the resulting  file lines
		$lang_date_format = FORMAT_DATE; // date format for the current language
		$event1 = 'softkey';
		$event2 = 'buy';
		$EVENT_ID = CStatEventType::ConditionSet($event1, $event2, $arEventType) . ' (' . $event1 . ' / ' . $event2 . ')';
		$SITE_ID = GetEventSiteID(); // short site identifier (ID)
		while (!feof($fp_in))
		{
			$arrCSV = fgetcsv($fp_in, 4096, $SEPARATOR);
			if (is_array($arrCSV) && count($arrCSV) > 1)
			{
				array_walk($arrCSV, 'CleanUpCsv');
				reset($arrCSV);
				$i++;
				// if it is the first line then
				if ($arrCSV[0] == 'AUTHOR_ID')
				{
					// get an array with the field numbers
					$arrS = array_flip($arrCSV);
				}
				elseif ($arrCSV[0] != 'AUTHOR_ID' && $arrS) // else form the CSV line in module format and write it to the resulting file
				{
					$arrRes = [];

					// ID of an event type;
					$arrRes[] = $EVENT_ID;

					// event3
					$arrRes[] = $arrCSV[$arrS['ORDER_ID']] . ' / ' . $arrCSV[$arrS['PROGRAM_ID']] . ' / ' . $arrCSV[$arrS['OPTION_ID']];

					// date
					$arrRes[] = $DB->FormatDate(trim($arrCSV[$arrS['PAID_DATE']]), 'DD.MM.YYYY', $lang_date_format);

					// additional parameter
					$ADDITIONAL_PARAMETER = $arrCSV[$arrS['REFERER1']];
					if (mb_strpos($ADDITIONAL_PARAMETER, $SITE_ID) === false)
					{
						$ADDITIONAL_PARAMETER = $arrCSV[$arrS['REFERER2']];
					}
					$arrRes[] = $ADDITIONAL_PARAMETER;

					// money sum
					$arrRes[] = $arrCSV[$arrS['AMOUNT']];

					// currency
					$arrRes[] = $arrCSV[$arrS['CURRENCY']];

					$PAID_UP = $arrCSV[$arrS['PAID_UP']];

					// if short site identifier exists in Additional parameter then
					if (mb_strpos($ADDITIONAL_PARAMETER, $SITE_ID) !== false && $PAID_UP == 'Y')
					{
						// write the line to the resulting file
						$j++;
						array_walk($arrRes, 'PrepareQuotes');
						$str = implode(',', $arrRes);
						if ($j > 1)
						{
							$str = "\n" . $str;
						}
						fputs($fp_out, $str);
					}
				}
			}
		}
		@fclose($fp_out);
	}
	@fclose($fp_in);
}

/*

CSV field description:

AUTHOR_ID - author company ID;
AUTHOR_NAME - author company name;
ORDER_ID - order ID;
BASKET_ID - order item ID;
DATE_INSERT - order creation date;
PROGRAM_ID - program ID;
OPTION_ID - program option ID;
PROGRAM_NAME - program name;
LID - sales region;
BUYER_NAME - full name of the buyer;
BUYER_COMPANY_ID - buyer company ID;
BUYER_COMPANY - buyer company name;
QUANTITY - number of copies;
AMOUNT - order amount;
CURRENCY - order currency;
CURRENCY_RATE_USD - order currency rate against USD;
AMOUNT_USER_CURRENCY - amount in the additional currency;
CURRENCY_RATE_USER_CURRENCY - additional currency rate against USD;
STATUS - current order status;
DATE_STATUS - date of the last status change;
DATE_DISPATCH - date the "dispatched" status was set;
CANCEL_REASON - order cancellation reason;
CANCEL_REASON_ANOTHER - free-form cancellation reason;
PAID_UP - whether the order is paid (Y/N)
PAID_DATE - order payment date;
DEALER_AGREEMENT_ID - dealer agreement ID;
DEALER_DISCOUNT - dealer discount;
BUYER_AGREEMENT_ID - buyer discount agreement ID;
BUYER_DISCOUNT - buyer discount;
COUPON - discount coupon value;
AUTHOR_AMOUNT - author royalty;
AUTHOR_AMOUNT_USER_CURRENCY - author royalty in the additional currency;
COMMISSION_AGREEMENT_ID - author agreement ID;
COMMISSION_AMOUNT - commission amount;
COMMISSION_CURRENCY - currency the author royalty is paid in;
DELIVERY_LID - office responsible for the order dispatch;
TRANSFER - whether the funds are transferred to the author internal account (Y/N);
AFFILIATE_ID - affiliate company ID;
AFFILIATE_NAME - affiliate company name;
AFFILIATE_URL_FROM - affiliate page the buyer came from;
AFFILIATE_URL_TO - page the buyer came to from the affiliate;
AFFILIATE_DATE - date of the transition from the affiliate;
AFFILIATE_AGREEMENT_ID - affiliate agreement ID;
AFFILIATE_AMOUNT - affiliate commission;
IP_ADDRESS - buyer IP address;
HTTP_HOST - buyer host;
HTTP_REFERER - page the buyer placed the order from;
HTTP_ACCEPT_LANGUAGE - buyer browser languages;
HTTP_USER_AGENT - buyer browser name;
REG_NAME - name for the registration;
REG_COMPANY - company name for the registration;
REG_EMAIL - email for the registration;
REG_ZIPCODE - zip code for the registration;
REG_LOCATION - location for the registration;
REG_CITY - city for the registration;
REG_ADDRESS - address for the registration;
REG_PHONE - phone for the registration;
REG_PARAM1 - additional field 1;
REG_PARAM2 - additional field 2;
REG_PARAM3 - additional field 3;
REFERER1 - referer1 parameter of the order link (ad campaign ID);
REFERER2 - referer2 parameter of the order link;
REF_URL_FROM - page the buyer came from within the ad campaign;
REF_URL_TO - page the buyer came to within the ad campaign;
REF_DATE - date of the ad campaign transition;
SESSION_REFERER - where the buyer came to the server from;
ORD_EMAIL - contact email of the order;
ORD_CONTACT_PERSON - contact person of the order;
ORD_COMPANY_NAME - company name of the order;
ORD_INN - taxpayer number of the order;
ORD_LOCATION - location of the order;
ORD_COUNTRY - country of the order;
ORD_ZIP_CODE - zip code of the order;
ORD_STATE - state of the order;
ORD_CITY - city of the order;
ORD_ADDRESS - legal address of the order;
ORD_ADDRESS_FACT - actual address of the order;
ORD_PHONE - phone of the order;
ORD_FAX - fax of the order;
ORD_OKONH - OKONH code of the order;
ORD_OKPO - OKPO code of the order;
ORG_TYPE_NAME - legal form of the payer;
PAYMENT_SYS_NAME - payment method name.
*/
