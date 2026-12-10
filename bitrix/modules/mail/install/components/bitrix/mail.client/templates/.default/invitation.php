<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	return;
}

$APPLICATION->IncludeComponent('bitrix:mail.client.invitation', '', [], $component);
