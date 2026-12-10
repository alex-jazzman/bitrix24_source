<?php

/**
 * Bitrix Framework
 * @package bitrix
 * @subpackage main
 * @copyright 2001-2026 Bitrix
 */

use Bitrix\Main;
use Bitrix\Main\Session\Legacy\HealerEarlySessionStart;
use Bitrix\Main\Config\Option;
use Dev\Main\Migrator\ModuleUpdater;

require_once __DIR__ . '/start.php';

$application = Main\HttpApplication::getInstance();
$application->initialize([
	'get' => $_GET,
	'post' => $_POST,
	'files' => $_FILES,
	'cookie' => $_COOKIE,
	'server' => $_SERVER,
	'env' => $_ENV
]);

if (class_exists('\Dev\Main\Migrator\ModuleUpdater'))
{
	ModuleUpdater::checkUpdates('main', __DIR__);
}

if (!Main\ModuleManager::isModuleInstalled('bitrix24'))
{
	// wwall rules
	(new Main\Security\W\WWall)->handle();
}

if (defined('SITE_ID'))
{
	define('LANG', SITE_ID);
}

$context = $application->getContext();
$context->initializeCulture(defined('LANG') ? LANG : null, defined('LANGUAGE_ID') ? LANGUAGE_ID : null);

// needs to be after culture initialization
$application->start();

// constants for compatibility
$culture = $context->getCulture();
define('SITE_CHARSET', $culture->getCharset());
define('FORMAT_DATE', $culture->getFormatDate());
define('FORMAT_DATETIME', $culture->getFormatDatetime());
define('LANG_CHARSET', SITE_CHARSET);

$site = $context->getSiteObject();
if (!defined('LANG'))
{
	define('LANG', ($site ? $site->getLid() : $context->getLanguage()));
}
define('SITE_DIR', ($site ? $site->getDir() : ''));
if (!defined('SITE_SERVER_NAME'))
{
	define('SITE_SERVER_NAME', ($site ? $site->getServerName() : ''));
}
define('LANG_DIR', SITE_DIR);

if (!defined('LANGUAGE_ID'))
{
	define('LANGUAGE_ID', $context->getLanguage());
}
define('LANG_ADMIN_LID', LANGUAGE_ID);

if (!defined('SITE_ID'))
{
	define('SITE_ID', LANG);
}

/** @global $lang */
$lang = $context->getLanguage();

//define global application object
$GLOBALS["APPLICATION"] = new CMain;

if (!defined("POST_FORM_ACTION_URI"))
{
	define("POST_FORM_ACTION_URI", htmlspecialcharsbx(GetRequestUri()));
}

$GLOBALS["MESS"] = [];
$GLOBALS["ALL_LANG_FILES"] = [];
IncludeModuleLangFile(__DIR__."/tools.php");
IncludeModuleLangFile(__FILE__);

error_reporting((int)Option::get("main", "error_reporting", E_COMPILE_ERROR | E_ERROR | E_CORE_ERROR | E_PARSE) & ~E_DEPRECATED & ~E_WARNING & ~E_NOTICE);

if (!defined("BX_COMP_MANAGED_CACHE") && Option::get("main", "component_managed_cache_on", "Y") != "N")
{
	define("BX_COMP_MANAGED_CACHE", true);
}

// global functions
require_once __DIR__ . "/filter_tools.php";

/*ZDUyZmZMTIwZTMzY2JmMTdmM2ViMzRiNzUzYTQ2OGQ0YjllZGM=*/$GLOBALS['_____242401299']= array(base64_decode('R2'.'V0'.'TW9kdWxlRXZlbn'.'R'.'z'),base64_decode('R'.'XhlY3V0Z'.'U1v'.'ZHVsZUV'.'2'.'Z'.'W50R'.'Xg='));$GLOBALS['____2097735029']= array(base64_decode('ZGVmaW5l'),base64_decode('YmF'.'zZ'.'TY0X2RlY29kZQ=='),base64_decode('dW5z'.'ZX'.'JpYWxpe'.'mU='),base64_decode('aXN'.'fYX'.'JyYXk='),base64_decode('aW5fYXJyYXk='),base64_decode('c2Vy'.'aWFsa'.'Xpl'),base64_decode('Y'.'m'.'FzZTY0X2Vu'.'Y29kZQ=='),base64_decode('bWt'.'0'.'a'.'W1l'),base64_decode('ZGF'.'0'.'ZQ='.'='),base64_decode(''.'ZGF0'.'Z'.'Q=='),base64_decode('c3RybGVu'),base64_decode('b'.'Wt0aW1l'),base64_decode('ZGF0'.'ZQ=='),base64_decode('ZG'.'F0Z'.'Q=='),base64_decode('bWV'.'0aG'.'9'.'kX2V4aXN0cw=='),base64_decode(''.'Y'.'2'.'FsbF91c2VyX2'.'Z'.'1b'.'mNfY'.'XJy'.'YXk='),base64_decode('c3Ry'.'bG'.'Vu'),base64_decode('c2'.'VyaWFsa'.'Xpl'),base64_decode('Y'.'mFzZTY0X'.'2VuY29'.'kZQ=='),base64_decode('c3R'.'ybGVu'),base64_decode('aXNfY'.'XJ'.'yYXk='),base64_decode(''.'c2'.'VyaWFs'.'aXpl'),base64_decode(''.'YmFzZTY0X2Vu'.'Y29kZQ'.'=='),base64_decode('c2'.'Vy'.'aW'.'FsaXpl'),base64_decode('Ym'.'FzZTY0X'.'2VuY'.'29'.'kZQ=='),base64_decode('aXNfYXJyYXk='),base64_decode('aXNf'.'YXJ'.'yYX'.'k='),base64_decode('a'.'W5fYXJyYXk='),base64_decode('aW5'.'fY'.'XJyY'.'Xk'.'='),base64_decode('bWt0a'.'W1l'),base64_decode('ZGF0ZQ=='),base64_decode('ZGF0ZQ=='),base64_decode('ZGF0ZQ='.'='),base64_decode(''.'b'.'Wt0'.'aW1l'),base64_decode('ZGF'.'0ZQ=='),base64_decode('Z'.'G'.'F0ZQ=='),base64_decode('aW5'.'fYXJyYXk='),base64_decode('c2'.'Vy'.'a'.'WFsaXpl'),base64_decode('YmF'.'zZTY0X'.'2'.'Vu'.'Y2'.'9'.'k'.'ZQ'.'=='),base64_decode('aW50dmF'.'s'),base64_decode('d'.'Glt'.'ZQ='.'='),base64_decode('ZmlsZV9le'.'GlzdHM='),base64_decode('c3R'.'yX3'.'JlcGxhY2'.'U='),base64_decode('Y2x'.'hc3NfZXhp'.'c3R'.'z'),base64_decode(''.'ZG'.'VmaW5l'));if(!function_exists(__NAMESPACE__.'\\___176172333')){function ___176172333($_24704185){static $_209507682= false; if($_209507682 == false) $_209507682=array('SU5'.'UUkFO'.'RV'.'RfRURJV'.'ElPT'.'g==','WQ==','b'.'W'.'Fpbg'.'==',''.'fm'.'NwZ'.'l9t'.'YXBfd'.'mFsd'.'WU=','','','YWxsb3dlZ'.'F'.'9'.'jbGFzc'.'2Vz','ZQ='.'=','Zg='.'=',''.'Z'.'Q==','Rg==','WA==',''.'Zg='.'=','b'.'WFp'.'bg==','fmN'.'wZl9tYXBfdmFsdWU=',''.'UG9ydGFs','Rg==','ZQ==','ZQ'.'='.'=','WA==','R'.'g==','RA'.'==',''.'RA==','bQ='.'=','ZA==','WQ==',''.'Zg==','Zg==',''.'Zg'.'==','Z'.'g='.'=','UG9ydG'.'F'.'s','Rg==','ZQ'.'==','Z'.'Q==','W'.'A='.'=','R'.'g==','RA='.'=','RA==','bQ==',''.'ZA==','WQ'.'==',''.'b'.'WFpbg'.'==','T24=','U'.'2V'.'0'.'d'.'Glu'.'Z'.'3NDaGFuZ'.'2U=','Zg==','Zg==',''.'Z'.'g'.'==',''.'Zg'.'==','bW'.'F'.'pbg==','fmNwZ'.'l9tYXBfdm'.'FsdWU=','ZQ='.'=',''.'Z'.'Q='.'=','RA==',''.'ZQ==','ZQ==','Zg==',''.'Zg==','Zg='.'=','ZQ==','bWFp'.'bg'.'==','fm'.'NwZl'.'9'.'tYXBfdmFsdWU=','ZQ'.'==','Zg==','Zg==','Zg==','Zg==',''.'bWF'.'pbg==',''.'fmNw'.'Z'.'l9t'.'YXB'.'f'.'dm'.'FsdWU=','ZQ==','Z'.'g='.'=',''.'UG9ydGFs',''.'UG9ydGFs','ZQ==','Z'.'Q==',''.'UG9y'.'dGFs','Rg==','WA='.'=','R'.'g'.'==','RA==','ZQ==','ZQ'.'==','RA==','bQ='.'=',''.'ZA==','WQ==',''.'ZQ==','W'.'A'.'==','Z'.'Q'.'='.'=','R'.'g='.'=','ZQ==','RA='.'=','Zg==','ZQ==','RA'.'='.'=','ZQ==','bQ==','Z'.'A='.'=','W'.'Q='.'=','Zg==',''.'Zg'.'==','Zg==','Zg==',''.'Zg==',''.'Zg==',''.'Zg==','Zg==','bWFpbg==','fm'.'N'.'wZ'.'l'.'9tYXBfdmFsdWU=','ZQ==','ZQ'.'==','UG9ydG'.'Fs','Rg'.'==','WA'.'==','VF'.'lQRQ==','REFURQ==','Rk'.'VBVF'.'V'.'SR'.'V'.'M'.'=','RV'.'hQSV'.'JFRA==','VFl'.'QRQ'.'='.'=','RA==','V'.'F'.'JZ'.'X'.'0R'.'B'.'W'.'VN'.'fQ0'.'9VTlQ=','REFURQ==','V'.'FJZX0'.'RBWV'.'NfQ09V'.'T'.'lQ=',''.'RVh'.'QS'.'VJFRA==','R'.'kV'.'BVFVSRVM=','Zg'.'==','Zg==','RE9DVU1'.'FTlRfUk'.'9PVA'.'='.'=','L2JpdHJp'.'eC9tb2R1bGV'.'zL'.'w==','L2luc'.'3R'.'hbGwvaW5kZX'.'g'.'ucGh'.'w',''.'Lg='.'=',''.'Xw==','c2Vhc'.'mNo','Tg==','','','QUN'.'U'.'SVZ'.'F','W'.'Q='.'=','c29j'.'aW'.'FsbmV0d29ya'.'w'.'==','YWxsb'.'3d'.'fZnJp'.'ZWxkcw==',''.'WQ'.'==','S'.'U'.'Q'.'=',''.'c'.'2'.'9jaWFsbmV0d29ya'.'w='.'=',''.'YWxs'.'b3df'.'ZnJ'.'p'.'ZWx'.'kcw='.'=','SU'.'Q=','c29jaWFsbmV0'.'d29ya'.'w==','YWxsb3d'.'fZnJpZWxkcw==','Tg==','','','QUN'.'US'.'VZF','WQ'.'==',''.'c29jaW'.'FsbmV0d29yaw==','YW'.'xsb3dfb'.'Wl'.'j'.'cm9'.'ibG'.'9'.'n'.'X3VzZ'.'XI=',''.'WQ==','SUQ=','c'.'29j'.'aWFsbm'.'V0d29y'.'aw==','YWx'.'sb'.'3d'.'fbWlj'.'cm9'.'ibG'.'9nX'.'3V'.'zZ'.'XI=',''.'SUQ=','c2'.'9ja'.'WFs'.'bmV0'.'d29'.'yaw='.'=','YWx'.'s'.'b'.'3df'.'bWljcm9i'.'b'.'G9nX3VzZ'.'X'.'I=','c29j'.'aWFsb'.'mV0d'.'2'.'9yaw'.'==','YW'.'xsb3dfbWljcm9i'.'bG9nX2dyb3Vw','W'.'Q==','SUQ'.'=','c2'.'9ja'.'WFsbmV0d'.'29yaw'.'==','YWxsb3d'.'f'.'bWljcm9'.'i'.'b'.'G9nX2dyb3'.'Vw',''.'SU'.'Q=','c29jaW'.'FsbmV0d'.'29yaw==','Y'.'Wxsb3dfb'.'Wljcm9ibG'.'9nX2d'.'yb3'.'Vw','Tg==','','',''.'Q'.'UNUSVZF','WQ'.'==','c2'.'9ja'.'WFsb'.'mV0d29'.'yaw==','YWxsb3'.'d'.'fZmlsZX'.'NfdXNl'.'cg='.'=','WQ='.'=','SUQ=','c29ja'.'W'.'FsbmV0'.'d29'.'y'.'aw='.'=',''.'YWxs'.'b3'.'dfZmlsZX'.'NfdXN'.'lcg='.'=','S'.'UQ'.'=','c29ja'.'WF'.'s'.'bmV0d2'.'9'.'y'.'aw'.'==','YWxsb3dfZmlsZXNfdXNlcg==','Tg==','','','QUNUSVZF','WQ='.'=','c29ja'.'WFsbm'.'V0d29ya'.'w==','YWx'.'sb3dfYmxvZ'.'191c2Vy','WQ==','SUQ'.'=','c29j'.'a'.'W'.'Fs'.'bm'.'V0d29yaw==','YW'.'x'.'sb3dfY'.'m'.'xv'.'Z1'.'91c2V'.'y','S'.'UQ=','c29'.'jaWFsbmV0d29yaw==','YWxsb3dfYmxvZ191c2Vy','Tg'.'==','','','QU'.'NUSVZF','WQ='.'=','c29jaWFsb'.'mV0d29ya'.'w='.'=',''.'YW'.'xsb3'.'df'.'c'.'Gh'.'vdG9fdXN'.'lcg==','WQ==','SUQ=','c29ja'.'WF'.'sbmV0'.'d29yaw'.'==','YWxs'.'b3d'.'fc'.'GhvdG9fdXNl'.'cg'.'==','SUQ=','c29jaWF'.'sbmV0d29yaw='.'=','YWxsb'.'3dfc'.'GhvdG9'.'fd'.'XNlc'.'g==',''.'Tg==','','',''.'Q'.'UNUSV'.'ZF','W'.'Q==','c29jaWFsb'.'mV'.'0d29ya'.'w==','YWxsb3dfZm'.'9ydW1'.'fd'.'XNlc'.'g'.'==','WQ='.'=','SUQ=','c'.'29j'.'a'.'WF'.'sb'.'mV0'.'d29'.'yaw==','YWx'.'sb3dfZ'.'m9ydW1f'.'dXNlcg'.'==','SUQ=','c'.'29j'.'aWFsbmV0d2'.'9yaw'.'='.'=',''.'YWxsb3dfZm'.'9'.'ydW1'.'fdX'.'Nlcg='.'=','Tg==','','',''.'QUNUSV'.'ZF','WQ='.'=','c29j'.'a'.'WFsbmV0d29yaw='.'=',''.'Y'.'Wxs'.'b3dfdGFza'.'3N'.'fdX'.'Nl'.'cg==','WQ==','SUQ=','c29jaWFs'.'bmV0d29yaw==',''.'YWxsb3df'.'dGFza3'.'N'.'fdXNl'.'cg==','SUQ=',''.'c'.'29j'.'aWFsbmV'.'0d29yaw==','Y'.'Wxsb3dfdGFza3'.'Nf'.'dXNlcg==',''.'c'.'29ja'.'WFsbmV0d29y'.'a'.'w==','YWx'.'sb3dfdGFz'.'a3NfZ'.'3Jvd'.'XA=','WQ==','SUQ=','c2'.'9jaWFs'.'bmV'.'0'.'d29yaw='.'=',''.'Y'.'Wxsb3'.'df'.'d'.'GFza3'.'NfZ3'.'Jv'.'dXA=','SU'.'Q=','c2'.'9'.'jaWF'.'sbmV0d'.'2'.'9yaw==',''.'YWxsb3dfd'.'GF'.'za3NfZ3JvdX'.'A=','dGFza3M=','T'.'g'.'==','','','Q'.'UNUSVZF',''.'WQ==','c29ja'.'WFsb'.'mV0d29yaw==','Y'.'Wxsb3dfY2'.'Fs'.'ZW5kY'.'XJ'.'fdXNl'.'c'.'g==','WQ==','SUQ'.'=','c'.'29ja'.'W'.'Fs'.'bmV'.'0d29yaw==',''.'YWxsb3'.'dfY2'.'FsZW5kYXJfdXN'.'lcg='.'=',''.'SUQ=',''.'c29'.'jaWFs'.'bmV0d29yaw==','YWxsb'.'3dfY'.'2'.'FsZW5kYXJfdXNlcg==',''.'c29jaWF'.'sbm'.'V0d'.'29y'.'a'.'w'.'==','Y'.'Wxsb3'.'df'.'Y2FsZW5kYX'.'JfZ3JvdXA'.'=','WQ='.'=','S'.'UQ=',''.'c29jaWFsbmV0d29yaw==',''.'YW'.'xsb3dfY'.'2FsZW5kYXJ'.'fZ3JvdXA=',''.'SUQ'.'=','c'.'29'.'j'.'aWFsb'.'mV0d29'.'yaw==','YWxs'.'b3d'.'fY2'.'FsZ'.'W'.'5'.'k'.'YXJ'.'f'.'Z'.'3Jv'.'dX'.'A=','QUNUSV'.'ZF','WQ==','Tg==','ZXh0'.'cm'.'FuZX'.'Q=','aW'.'Jsb2Nr','T'.'25BZ'.'nR'.'lcklCbG9'.'ja0V'.'sZW1l'.'bnRVcGRh'.'dG'.'U=',''.'aW50cmFu'.'ZXQ=','Q0ludHJh'.'bmV0R'.'XZlbnRIYW5kbGV'.'y'.'cw==','U1'.'BSZWdpc3Rlcl'.'V'.'wZ'.'GF0ZW'.'R'.'JdG'.'V'.'t','Q0l'.'udHJ'.'hbmV0U2h'.'h'.'c'.'mVwb2lu'.'d'.'Do6QWd'.'l'.'b'.'nRM'.'aXN'.'0cygpO'.'w==','a'.'W50'.'cmFuZXQ=','T'.'g==','Q0lud'.'HJhbm'.'V0U2hhcm'.'Vw'.'b'.'2ludDo6QWdlb'.'nRRdWV1ZS'.'gpOw==','aW'.'50cmFuZXQ=','Tg==','Q0'.'ludHJhb'.'mV0U2hhcmV'.'wb2ludDo6Q'.'W'.'dlbnRVcGR'.'h'.'dG'.'UoKTs'.'=','aW50c'.'mFuZXQ'.'=',''.'Tg='.'=',''.'aWJsb'.'2Nr','T'.'2'.'5BZnRlcklCbG'.'9j'.'a'.'0V'.'sZW1'.'lbnRBZG'.'Q=','aW50'.'cm'.'F'.'uZXQ=','Q0ludHJhbm'.'V0RXZl'.'b'.'n'.'RIYW'.'5'.'kbGVycw='.'=',''.'U1BSZWdpc'.'3RlclV'.'w'.'ZGF0ZWRJdGVt','aWJsb2Nr','T2'.'5BZn'.'RlcklCbG9j'.'a0VsZW1l'.'bnRVcGRhdGU=','aW'.'50cm'.'FuZXQ=','Q0l'.'udHJhbmV0'.'R'.'XZlbn'.'RIYW5kbGVycw==','U1B'.'SZWdpc3RlclVwZ'.'GF0ZW'.'RJdGVt','Q0l'.'udHJ'.'hb'.'mV0U'.'2h'.'hcmV'.'wb2'.'lud'.'D'.'o'.'6Q'.'Wdl'.'bnR'.'MaXN'.'0'.'cygpOw'.'==','aW50'.'c'.'mFuZX'.'Q=','Q0ludHJ'.'hbm'.'V0U2'.'h'.'hcmVwb2'.'l'.'ud'.'Do6QWd'.'lb'.'nR'.'R'.'dWV1Z'.'SgpO'.'w==','a'.'W'.'50cmFuZ'.'XQ=','Q0ludHJ'.'hbmV0U'.'2h'.'hc'.'mVwb2l'.'udDo'.'6Q'.'WdlbnRVcGRh'.'dGUoKT'.'s'.'=','aW50'.'cmFuZXQ=','Y'.'3'.'J'.'t','bWFp'.'bg='.'=','T25CZWZ'.'vcmV'.'Qc'.'m'.'9sb2'.'c=','bWFpb'.'g==',''.'Q1dpemFyZ'.'FNvbFBhbmVsSW50cmFuZXQ=',''.'U2hvd1BhbmV'.'s',''.'L21vZHVsZ'.'XMvaW'.'50cmFu'.'ZXQvcGFuZ'.'Wxf'.'Yn'.'V'.'0dG9uL'.'nBocA'.'==',''.'R'.'U5'.'DT'.'0RF','WQ==');return base64_decode($_209507682[$_24704185]);}};$GLOBALS['____2097735029'][0](___176172333(0), ___176172333(1));class CBXFeatures{ private static $_1600734358= 30; private static $_1639267177= array( "Portal" => array( "CompanyCalendar", "CompanyPhoto", "CompanyVideo", "CompanyCareer", "StaffChanges", "StaffAbsence", "CommonDocuments", "MeetingRoomBookingSystem", "Wiki", "Learning", "Vote", "WebLink", "Subscribe", "Friends", "PersonalFiles", "PersonalBlog", "PersonalPhoto", "PersonalForum", "Blog", "Forum", "Gallery", "Board", "MicroBlog", "WebMessenger",), "Communications" => array( "Tasks", "Calendar", "Workgroups", "Jabber", "VideoConference", "Extranet", "SMTP", "Requests", "DAV", "intranet_sharepoint", "timeman", "Idea", "Meeting", "EventList", "Salary", "XDImport",), "Enterprise" => array( "BizProc", "Lists", "Support", "Analytics", "crm", "Controller", "LdapUnlimitedUsers",), "Holding" => array( "Cluster", "MultiSites",),); private static $_790852227= null; private static $_739930670= null; private static function __824051023(){ if(self::$_790852227 === null){ self::$_790852227= array(); foreach(self::$_1639267177 as $_1875039950 => $_401484703){ foreach($_401484703 as $_185909737) self::$_790852227[$_185909737]= $_1875039950;}} if(self::$_739930670 === null){ self::$_739930670= array(); $_1322377180= COption::GetOptionString(___176172333(2), ___176172333(3), ___176172333(4)); if($_1322377180 != ___176172333(5)){ $_1322377180= $GLOBALS['____2097735029'][1]($_1322377180); $_1322377180= $GLOBALS['____2097735029'][2]($_1322377180,[___176172333(6) => false]); if($GLOBALS['____2097735029'][3]($_1322377180)){ self::$_739930670= $_1322377180;}} if(empty(self::$_739930670)){ self::$_739930670= array(___176172333(7) => array(), ___176172333(8) => array());}}} public static function InitiateEditionsSettings($_685919442){ self::__824051023(); $_1401592094= array(); foreach(self::$_1639267177 as $_1875039950 => $_401484703){ $_1692544287= $GLOBALS['____2097735029'][4]($_1875039950, $_685919442); self::$_739930670[___176172333(9)][$_1875039950]=($_1692544287? array(___176172333(10)): array(___176172333(11))); foreach($_401484703 as $_185909737){ self::$_739930670[___176172333(12)][$_185909737]= $_1692544287; if(!$_1692544287) $_1401592094[]= array($_185909737, false);}} $_442675500= $GLOBALS['____2097735029'][5](self::$_739930670); $_442675500= $GLOBALS['____2097735029'][6]($_442675500); COption::SetOptionString(___176172333(13), ___176172333(14), $_442675500); foreach($_1401592094 as $_1247808525) self::__574420189($_1247808525[(1240/2-620)], $_1247808525[round(0+1)]);} public static function IsFeatureEnabled($_185909737){ if($_185909737 == '') return true; self::__824051023(); if(!isset(self::$_790852227[$_185909737])) return true; if(self::$_790852227[$_185909737] == ___176172333(15)) $_67497105= array(___176172333(16)); elseif(isset(self::$_739930670[___176172333(17)][self::$_790852227[$_185909737]])) $_67497105= self::$_739930670[___176172333(18)][self::$_790852227[$_185909737]]; else $_67497105= array(___176172333(19)); if($_67497105[(966-2*483)] != ___176172333(20) && $_67497105[(239*2-478)] != ___176172333(21)){ return false;} elseif($_67497105[(222*2-444)] == ___176172333(22)){ if($_67497105[round(0+0.2+0.2+0.2+0.2+0.2)]< $GLOBALS['____2097735029'][7]((856-2*428), min(192,0,64),(187*2-374), Date(___176172333(23)), $GLOBALS['____2097735029'][8](___176172333(24))- self::$_1600734358, $GLOBALS['____2097735029'][9](___176172333(25)))){ if(!isset($_67497105[round(0+0.5+0.5+0.5+0.5)]) ||!$_67497105[round(0+0.66666666666667+0.66666666666667+0.66666666666667)]) self::__583029528(self::$_790852227[$_185909737]); return false;}} return!isset(self::$_739930670[___176172333(26)][$_185909737]) || self::$_739930670[___176172333(27)][$_185909737];} public static function IsFeatureInstalled($_185909737){ if($GLOBALS['____2097735029'][10]($_185909737) <= 0) return true; self::__824051023(); return(isset(self::$_739930670[___176172333(28)][$_185909737]) && self::$_739930670[___176172333(29)][$_185909737]);} public static function IsFeatureEditable($_185909737){ if($_185909737 == '') return true; self::__824051023(); if(!isset(self::$_790852227[$_185909737])) return true; if(self::$_790852227[$_185909737] == ___176172333(30)) $_67497105= array(___176172333(31)); elseif(isset(self::$_739930670[___176172333(32)][self::$_790852227[$_185909737]])) $_67497105= self::$_739930670[___176172333(33)][self::$_790852227[$_185909737]]; else $_67497105= array(___176172333(34)); if($_67497105[min(136,0,45.333333333333)] != ___176172333(35) && $_67497105[(872-2*436)] != ___176172333(36)){ return false;} elseif($_67497105[min(82,0,27.333333333333)] == ___176172333(37)){ if($_67497105[round(0+0.33333333333333+0.33333333333333+0.33333333333333)]< $GLOBALS['____2097735029'][11](min(126,0,42),(998-2*499),(217*2-434), Date(___176172333(38)), $GLOBALS['____2097735029'][12](___176172333(39))- self::$_1600734358, $GLOBALS['____2097735029'][13](___176172333(40)))){ if(!isset($_67497105[round(0+2)]) ||!$_67497105[round(0+0.5+0.5+0.5+0.5)]) self::__583029528(self::$_790852227[$_185909737]); return false;}} return true;} private static function __574420189($_185909737, $_1250096082){ if($GLOBALS['____2097735029'][14]("CBXFeatures", "On".$_185909737."SettingsChange")) $GLOBALS['____2097735029'][15](array("CBXFeatures", "On".$_185909737."SettingsChange"), array($_185909737, $_1250096082)); $_1185359839= $GLOBALS['_____242401299'][0](___176172333(41), ___176172333(42).$_185909737.___176172333(43)); while($_1850563405= $_1185359839->Fetch()) $GLOBALS['_____242401299'][1]($_1850563405, array($_185909737, $_1250096082));} public static function SetFeatureEnabled($_185909737, $_1250096082= true, $_1673529959= true){ if($GLOBALS['____2097735029'][16]($_185909737) <= 0) return; if(!self::IsFeatureEditable($_185909737)) $_1250096082= false; $_1250096082= (bool)$_1250096082; self::__824051023(); $_227187718=(!isset(self::$_739930670[___176172333(44)][$_185909737]) && $_1250096082 || isset(self::$_739930670[___176172333(45)][$_185909737]) && $_1250096082 != self::$_739930670[___176172333(46)][$_185909737]); self::$_739930670[___176172333(47)][$_185909737]= $_1250096082; $_442675500= $GLOBALS['____2097735029'][17](self::$_739930670); $_442675500= $GLOBALS['____2097735029'][18]($_442675500); COption::SetOptionString(___176172333(48), ___176172333(49), $_442675500); if($_227187718 && $_1673529959) self::__574420189($_185909737, $_1250096082);} private static function __583029528($_1875039950){ if($GLOBALS['____2097735029'][19]($_1875039950) <= 0 || $_1875039950 == "Portal") return; self::__824051023(); if(!isset(self::$_739930670[___176172333(50)][$_1875039950]) || self::$_739930670[___176172333(51)][$_1875039950][(167*2-334)] != ___176172333(52)) return; if(isset(self::$_739930670[___176172333(53)][$_1875039950][round(0+1+1)]) && self::$_739930670[___176172333(54)][$_1875039950][round(0+0.5+0.5+0.5+0.5)]) return; $_1401592094= array(); if(isset(self::$_1639267177[$_1875039950]) && $GLOBALS['____2097735029'][20](self::$_1639267177[$_1875039950])){ foreach(self::$_1639267177[$_1875039950] as $_185909737){ if(isset(self::$_739930670[___176172333(55)][$_185909737]) && self::$_739930670[___176172333(56)][$_185909737]){ self::$_739930670[___176172333(57)][$_185909737]= false; $_1401592094[]= array($_185909737, false);}} self::$_739930670[___176172333(58)][$_1875039950][round(0+0.4+0.4+0.4+0.4+0.4)]= true;} $_442675500= $GLOBALS['____2097735029'][21](self::$_739930670); $_442675500= $GLOBALS['____2097735029'][22]($_442675500); COption::SetOptionString(___176172333(59), ___176172333(60), $_442675500); foreach($_1401592094 as $_1247808525) self::__574420189($_1247808525[(912-2*456)], $_1247808525[round(0+0.25+0.25+0.25+0.25)]);} public static function ModifyFeaturesSettings($_685919442, $_401484703){ self::__824051023(); foreach($_685919442 as $_1875039950 => $_333213975) self::$_739930670[___176172333(61)][$_1875039950]= $_333213975; $_1401592094= array(); foreach($_401484703 as $_185909737 => $_1250096082){ if(!isset(self::$_739930670[___176172333(62)][$_185909737]) && $_1250096082 || isset(self::$_739930670[___176172333(63)][$_185909737]) && $_1250096082 != self::$_739930670[___176172333(64)][$_185909737]) $_1401592094[]= array($_185909737, $_1250096082); self::$_739930670[___176172333(65)][$_185909737]= $_1250096082;} $_442675500= $GLOBALS['____2097735029'][23](self::$_739930670); $_442675500= $GLOBALS['____2097735029'][24]($_442675500); COption::SetOptionString(___176172333(66), ___176172333(67), $_442675500); self::$_739930670= null; foreach($_1401592094 as $_1247808525) self::__574420189($_1247808525[(238*2-476)], $_1247808525[round(0+1)]);} public static function SaveFeaturesSettings($_1934853132, $_1178289490){ self::__824051023(); $_219704120= array(___176172333(68) => array(), ___176172333(69) => array()); if(!$GLOBALS['____2097735029'][25]($_1934853132)) $_1934853132= array(); if(!$GLOBALS['____2097735029'][26]($_1178289490)) $_1178289490= array(); if(!$GLOBALS['____2097735029'][27](___176172333(70), $_1934853132)) $_1934853132[]= ___176172333(71); foreach(self::$_1639267177 as $_1875039950 => $_401484703){ if(isset(self::$_739930670[___176172333(72)][$_1875039950])){ $_606021181= self::$_739930670[___176172333(73)][$_1875039950];} else{ $_606021181=($_1875039950 == ___176172333(74)? array(___176172333(75)): array(___176172333(76)));} if($_606021181[min(20,0,6.6666666666667)] == ___176172333(77) || $_606021181[(774-2*387)] == ___176172333(78)){ $_219704120[___176172333(79)][$_1875039950]= $_606021181;} else{ if($GLOBALS['____2097735029'][28]($_1875039950, $_1934853132)) $_219704120[___176172333(80)][$_1875039950]= array(___176172333(81), $GLOBALS['____2097735029'][29]((1032/2-516), min(240,0,80),(810-2*405), $GLOBALS['____2097735029'][30](___176172333(82)), $GLOBALS['____2097735029'][31](___176172333(83)), $GLOBALS['____2097735029'][32](___176172333(84)))); else $_219704120[___176172333(85)][$_1875039950]= array(___176172333(86));}} $_1401592094= array(); foreach(self::$_790852227 as $_185909737 => $_1875039950){ if($_219704120[___176172333(87)][$_1875039950][(806-2*403)] != ___176172333(88) && $_219704120[___176172333(89)][$_1875039950][(140*2-280)] != ___176172333(90)){ $_219704120[___176172333(91)][$_185909737]= false;} else{ if($_219704120[___176172333(92)][$_1875039950][(190*2-380)] == ___176172333(93) && $_219704120[___176172333(94)][$_1875039950][round(0+0.5+0.5)]< $GLOBALS['____2097735029'][33]((210*2-420),(796-2*398), min(24,0,8), Date(___176172333(95)), $GLOBALS['____2097735029'][34](___176172333(96))- self::$_1600734358, $GLOBALS['____2097735029'][35](___176172333(97)))) $_219704120[___176172333(98)][$_185909737]= false; else $_219704120[___176172333(99)][$_185909737]= $GLOBALS['____2097735029'][36]($_185909737, $_1178289490); if(!isset(self::$_739930670[___176172333(100)][$_185909737]) && $_219704120[___176172333(101)][$_185909737] || isset(self::$_739930670[___176172333(102)][$_185909737]) && $_219704120[___176172333(103)][$_185909737] != self::$_739930670[___176172333(104)][$_185909737]) $_1401592094[]= array($_185909737, $_219704120[___176172333(105)][$_185909737]);}} $_442675500= $GLOBALS['____2097735029'][37]($_219704120); $_442675500= $GLOBALS['____2097735029'][38]($_442675500); COption::SetOptionString(___176172333(106), ___176172333(107), $_442675500); self::$_739930670= null; foreach($_1401592094 as $_1247808525) self::__574420189($_1247808525[min(200,0,66.666666666667)], $_1247808525[round(0+0.25+0.25+0.25+0.25)]);} public static function GetFeaturesList(){ self::__824051023(); $_480255405= array(); foreach(self::$_1639267177 as $_1875039950 => $_401484703){ if(isset(self::$_739930670[___176172333(108)][$_1875039950])){ $_606021181= self::$_739930670[___176172333(109)][$_1875039950];} else{ $_606021181=($_1875039950 == ___176172333(110)? array(___176172333(111)): array(___176172333(112)));} $_480255405[$_1875039950]= array( ___176172333(113) => $_606021181[min(170,0,56.666666666667)], ___176172333(114) => $_606021181[round(0+0.2+0.2+0.2+0.2+0.2)], ___176172333(115) => array(),); $_480255405[$_1875039950][___176172333(116)]= false; if($_480255405[$_1875039950][___176172333(117)] == ___176172333(118)){ $_480255405[$_1875039950][___176172333(119)]= $GLOBALS['____2097735029'][39](($GLOBALS['____2097735029'][40]()- $_480255405[$_1875039950][___176172333(120)])/ round(0+86400)); if($_480255405[$_1875039950][___176172333(121)]> self::$_1600734358) $_480255405[$_1875039950][___176172333(122)]= true;} foreach($_401484703 as $_185909737) $_480255405[$_1875039950][___176172333(123)][$_185909737]=(!isset(self::$_739930670[___176172333(124)][$_185909737]) || self::$_739930670[___176172333(125)][$_185909737]);} return $_480255405;} private static function __886351007($_1615030026, $_770152631){ if(IsModuleInstalled($_1615030026) == $_770152631) return true; $_1516776414= $_SERVER[___176172333(126)].___176172333(127).$_1615030026.___176172333(128); if(!$GLOBALS['____2097735029'][41]($_1516776414)) return false; include_once($_1516776414); $_308922007= $GLOBALS['____2097735029'][42](___176172333(129), ___176172333(130), $_1615030026); if(!$GLOBALS['____2097735029'][43]($_308922007)) return false; $_879257753= new $_308922007; if($_770152631){ if(!$_879257753->InstallDB()) return false; $_879257753->InstallEvents(); if(!$_879257753->InstallFiles()) return false;} else{ if(CModule::IncludeModule(___176172333(131))) CSearch::DeleteIndex($_1615030026); UnRegisterModule($_1615030026);} return true;} protected static function OnRequestsSettingsChange($_185909737, $_1250096082){ self::__886351007("form", $_1250096082);} protected static function OnLearningSettingsChange($_185909737, $_1250096082){ self::__886351007("learning", $_1250096082);} protected static function OnJabberSettingsChange($_185909737, $_1250096082){ self::__886351007("xmpp", $_1250096082);} protected static function OnVideoConferenceSettingsChange($_185909737, $_1250096082){} protected static function OnBizProcSettingsChange($_185909737, $_1250096082){ self::__886351007("bizprocdesigner", $_1250096082);} protected static function OnListsSettingsChange($_185909737, $_1250096082){ self::__886351007("lists", $_1250096082);} protected static function OnWikiSettingsChange($_185909737, $_1250096082){ self::__886351007("wiki", $_1250096082);} protected static function OnSupportSettingsChange($_185909737, $_1250096082){ self::__886351007("support", $_1250096082);} protected static function OnControllerSettingsChange($_185909737, $_1250096082){ self::__886351007("controller", $_1250096082);} protected static function OnAnalyticsSettingsChange($_185909737, $_1250096082){ self::__886351007("statistic", $_1250096082);} protected static function OnVoteSettingsChange($_185909737, $_1250096082){ self::__886351007("vote", $_1250096082);} protected static function OnFriendsSettingsChange($_185909737, $_1250096082){ if($_1250096082) $_1503505332= "Y"; else $_1503505332= ___176172333(132); $_1350876107= CSite::GetList(___176172333(133), ___176172333(134), array(___176172333(135) => ___176172333(136))); while($_312327407= $_1350876107->Fetch()){ if(COption::GetOptionString(___176172333(137), ___176172333(138), ___176172333(139), $_312327407[___176172333(140)]) != $_1503505332){ COption::SetOptionString(___176172333(141), ___176172333(142), $_1503505332, false, $_312327407[___176172333(143)]); COption::SetOptionString(___176172333(144), ___176172333(145), $_1503505332);}}} protected static function OnMicroBlogSettingsChange($_185909737, $_1250096082){ if($_1250096082) $_1503505332= "Y"; else $_1503505332= ___176172333(146); $_1350876107= CSite::GetList(___176172333(147), ___176172333(148), array(___176172333(149) => ___176172333(150))); while($_312327407= $_1350876107->Fetch()){ if(COption::GetOptionString(___176172333(151), ___176172333(152), ___176172333(153), $_312327407[___176172333(154)]) != $_1503505332){ COption::SetOptionString(___176172333(155), ___176172333(156), $_1503505332, false, $_312327407[___176172333(157)]); COption::SetOptionString(___176172333(158), ___176172333(159), $_1503505332);} if(COption::GetOptionString(___176172333(160), ___176172333(161), ___176172333(162), $_312327407[___176172333(163)]) != $_1503505332){ COption::SetOptionString(___176172333(164), ___176172333(165), $_1503505332, false, $_312327407[___176172333(166)]); COption::SetOptionString(___176172333(167), ___176172333(168), $_1503505332);}}} protected static function OnPersonalFilesSettingsChange($_185909737, $_1250096082){ if($_1250096082) $_1503505332= "Y"; else $_1503505332= ___176172333(169); $_1350876107= CSite::GetList(___176172333(170), ___176172333(171), array(___176172333(172) => ___176172333(173))); while($_312327407= $_1350876107->Fetch()){ if(COption::GetOptionString(___176172333(174), ___176172333(175), ___176172333(176), $_312327407[___176172333(177)]) != $_1503505332){ COption::SetOptionString(___176172333(178), ___176172333(179), $_1503505332, false, $_312327407[___176172333(180)]); COption::SetOptionString(___176172333(181), ___176172333(182), $_1503505332);}}} protected static function OnPersonalBlogSettingsChange($_185909737, $_1250096082){ if($_1250096082) $_1503505332= "Y"; else $_1503505332= ___176172333(183); $_1350876107= CSite::GetList(___176172333(184), ___176172333(185), array(___176172333(186) => ___176172333(187))); while($_312327407= $_1350876107->Fetch()){ if(COption::GetOptionString(___176172333(188), ___176172333(189), ___176172333(190), $_312327407[___176172333(191)]) != $_1503505332){ COption::SetOptionString(___176172333(192), ___176172333(193), $_1503505332, false, $_312327407[___176172333(194)]); COption::SetOptionString(___176172333(195), ___176172333(196), $_1503505332);}}} protected static function OnPersonalPhotoSettingsChange($_185909737, $_1250096082){ if($_1250096082) $_1503505332= "Y"; else $_1503505332= ___176172333(197); $_1350876107= CSite::GetList(___176172333(198), ___176172333(199), array(___176172333(200) => ___176172333(201))); while($_312327407= $_1350876107->Fetch()){ if(COption::GetOptionString(___176172333(202), ___176172333(203), ___176172333(204), $_312327407[___176172333(205)]) != $_1503505332){ COption::SetOptionString(___176172333(206), ___176172333(207), $_1503505332, false, $_312327407[___176172333(208)]); COption::SetOptionString(___176172333(209), ___176172333(210), $_1503505332);}}} protected static function OnPersonalForumSettingsChange($_185909737, $_1250096082){ if($_1250096082) $_1503505332= "Y"; else $_1503505332= ___176172333(211); $_1350876107= CSite::GetList(___176172333(212), ___176172333(213), array(___176172333(214) => ___176172333(215))); while($_312327407= $_1350876107->Fetch()){ if(COption::GetOptionString(___176172333(216), ___176172333(217), ___176172333(218), $_312327407[___176172333(219)]) != $_1503505332){ COption::SetOptionString(___176172333(220), ___176172333(221), $_1503505332, false, $_312327407[___176172333(222)]); COption::SetOptionString(___176172333(223), ___176172333(224), $_1503505332);}}} protected static function OnTasksSettingsChange($_185909737, $_1250096082){ if($_1250096082) $_1503505332= "Y"; else $_1503505332= ___176172333(225); $_1350876107= CSite::GetList(___176172333(226), ___176172333(227), array(___176172333(228) => ___176172333(229))); while($_312327407= $_1350876107->Fetch()){ if(COption::GetOptionString(___176172333(230), ___176172333(231), ___176172333(232), $_312327407[___176172333(233)]) != $_1503505332){ COption::SetOptionString(___176172333(234), ___176172333(235), $_1503505332, false, $_312327407[___176172333(236)]); COption::SetOptionString(___176172333(237), ___176172333(238), $_1503505332);} if(COption::GetOptionString(___176172333(239), ___176172333(240), ___176172333(241), $_312327407[___176172333(242)]) != $_1503505332){ COption::SetOptionString(___176172333(243), ___176172333(244), $_1503505332, false, $_312327407[___176172333(245)]); COption::SetOptionString(___176172333(246), ___176172333(247), $_1503505332);}} self::__886351007(___176172333(248), $_1250096082);} protected static function OnCalendarSettingsChange($_185909737, $_1250096082){ if($_1250096082) $_1503505332= "Y"; else $_1503505332= ___176172333(249); $_1350876107= CSite::GetList(___176172333(250), ___176172333(251), array(___176172333(252) => ___176172333(253))); while($_312327407= $_1350876107->Fetch()){ if(COption::GetOptionString(___176172333(254), ___176172333(255), ___176172333(256), $_312327407[___176172333(257)]) != $_1503505332){ COption::SetOptionString(___176172333(258), ___176172333(259), $_1503505332, false, $_312327407[___176172333(260)]); COption::SetOptionString(___176172333(261), ___176172333(262), $_1503505332);} if(COption::GetOptionString(___176172333(263), ___176172333(264), ___176172333(265), $_312327407[___176172333(266)]) != $_1503505332){ COption::SetOptionString(___176172333(267), ___176172333(268), $_1503505332, false, $_312327407[___176172333(269)]); COption::SetOptionString(___176172333(270), ___176172333(271), $_1503505332);}}} protected static function OnSMTPSettingsChange($_185909737, $_1250096082){ self::__886351007("mail", $_1250096082);} protected static function OnExtranetSettingsChange($_185909737, $_1250096082){ $_1942554561= COption::GetOptionString("extranet", "extranet_site", ""); if($_1942554561){ $_902574466= new CSite; $_902574466->Update($_1942554561, array(___176172333(272) =>($_1250096082? ___176172333(273): ___176172333(274))));} self::__886351007(___176172333(275), $_1250096082);} protected static function OnDAVSettingsChange($_185909737, $_1250096082){ self::__886351007("dav", $_1250096082);} protected static function OntimemanSettingsChange($_185909737, $_1250096082){ self::__886351007("timeman", $_1250096082);} protected static function Onintranet_sharepointSettingsChange($_185909737, $_1250096082){ if($_1250096082){ RegisterModuleDependences("iblock", "OnAfterIBlockElementAdd", "intranet", "CIntranetEventHandlers", "SPRegisterUpdatedItem"); RegisterModuleDependences(___176172333(276), ___176172333(277), ___176172333(278), ___176172333(279), ___176172333(280)); CAgent::AddAgent(___176172333(281), ___176172333(282), ___176172333(283), round(0+100+100+100+100+100)); CAgent::AddAgent(___176172333(284), ___176172333(285), ___176172333(286), round(0+75+75+75+75)); CAgent::AddAgent(___176172333(287), ___176172333(288), ___176172333(289), round(0+1200+1200+1200));} else{ UnRegisterModuleDependences(___176172333(290), ___176172333(291), ___176172333(292), ___176172333(293), ___176172333(294)); UnRegisterModuleDependences(___176172333(295), ___176172333(296), ___176172333(297), ___176172333(298), ___176172333(299)); CAgent::RemoveAgent(___176172333(300), ___176172333(301)); CAgent::RemoveAgent(___176172333(302), ___176172333(303)); CAgent::RemoveAgent(___176172333(304), ___176172333(305));}} protected static function OncrmSettingsChange($_185909737, $_1250096082){ if($_1250096082) COption::SetOptionString("crm", "form_features", "Y"); self::__886351007(___176172333(306), $_1250096082);} protected static function OnClusterSettingsChange($_185909737, $_1250096082){ self::__886351007("cluster", $_1250096082);} protected static function OnMultiSitesSettingsChange($_185909737, $_1250096082){ if($_1250096082) RegisterModuleDependences("main", "OnBeforeProlog", "main", "CWizardSolPanelIntranet", "ShowPanel", 100, "/modules/intranet/panel_button.php"); else UnRegisterModuleDependences(___176172333(307), ___176172333(308), ___176172333(309), ___176172333(310), ___176172333(311), ___176172333(312));} protected static function OnIdeaSettingsChange($_185909737, $_1250096082){ self::__886351007("idea", $_1250096082);} protected static function OnMeetingSettingsChange($_185909737, $_1250096082){ self::__886351007("meeting", $_1250096082);} protected static function OnXDImportSettingsChange($_185909737, $_1250096082){ self::__886351007("xdimport", $_1250096082);}} $GLOBALS['____2097735029'][44](___176172333(313), ___176172333(314));/**/			//Do not remove this

// Component 2.0 template engines
$GLOBALS['arCustomTemplateEngines'] = [];

// User fields manager
$GLOBALS['USER_FIELD_MANAGER'] = new CUserTypeManager;

if (file_exists(($_fname = __DIR__ . "/classes/general/update_db_updater.php")))
{
	$US_HOST_PROCESS_MAIN = false;
	include $_fname;
}

if (($_fname = getLocalPath("init.php")) !== false)
{
	include_once $_SERVER["DOCUMENT_ROOT"] . $_fname;
}

if (($_fname = getLocalPath("php_interface/init.php", BX_PERSONAL_ROOT)) !== false)
{
	include_once $_SERVER["DOCUMENT_ROOT"] . $_fname;
}

if (($_fname = getLocalPath("php_interface/" . SITE_ID . "/init.php", BX_PERSONAL_ROOT)) !== false)
{
	include_once $_SERVER["DOCUMENT_ROOT"] . $_fname;
}

if ((!(defined("STATISTIC_ONLY") && STATISTIC_ONLY && !str_starts_with($GLOBALS["APPLICATION"]->GetCurPage(), BX_ROOT . "/admin/"))) && Option::get("main", "include_charset", "Y") == "Y" && LANG_CHARSET != '')
{
	header("Content-Type: text/html; charset=".LANG_CHARSET);
}

$license = $application->getLicense();
header("X-Powered-CMS: Bitrix Site Manager (" . ($license->isDemoKey() ? "DEMO" : $license->getPublicHashKey()) . ")");

if (Option::get("main", "update_devsrv") == "Y")
{
	header("X-DevSrv-CMS: Bitrix");
}

$healerOfEarlySessionStart = new HealerEarlySessionStart();
$healerOfEarlySessionStart->process($application->getKernelSession());

$kernelSession = $application->getKernelSession();
$kernelSession->start();
$application->getSessionLocalStorageManager()->setUniqueId($kernelSession->getId());

foreach (GetModuleEvents("main", "OnPageStart", true) as $arEvent)
{
	ExecuteModuleEventEx($arEvent);
}

//define global user object
$GLOBALS["USER"] = new CUser;

//session control from group policy
$arPolicy = $GLOBALS["USER"]->GetSecurityPolicy();
$currTime = time();
if (
	(
		//IP address changed
		$kernelSession['SESS_IP']
		&& $arPolicy["SESSION_IP_MASK"] != ''
		&& (
			(ip2long($arPolicy["SESSION_IP_MASK"]) & ip2long($kernelSession['SESS_IP']))
			!=
			(ip2long($arPolicy["SESSION_IP_MASK"]) & ip2long($_SERVER['REMOTE_ADDR']))
		)
	)
	||
	(
		//session timeout
		$arPolicy["SESSION_TIMEOUT"] > 0
		&& $kernelSession['SESS_TIME'] > 0
		&& ($currTime - $arPolicy["SESSION_TIMEOUT"] * 60) > $kernelSession['SESS_TIME']
	)
	||
	(
		//signed session
		isset($kernelSession["BX_SESSION_SIGN"])
		&& $kernelSession["BX_SESSION_SIGN"] !== bitrix_sess_sign()
	)
	||
	(
		//session manually expired, e.g. in $User->LoginHitByHash
		isSessionExpired()
	)
)
{
	$compositeSessionManager = $application->getCompositeSessionManager();
	$application->getSessionLocalStorageManager()->reset();
	$compositeSessionManager->destroy();

	$application->getSession()->setId(Main\Security\Random::getString(32));
	$compositeSessionManager->start();
	$application->getSessionLocalStorageManager()->setUniqueId($kernelSession->getId());

	$GLOBALS["USER"] = new CUser;
}
$kernelSession['SESS_IP'] = $_SERVER['REMOTE_ADDR'] ?? null;
if (empty($kernelSession['SESS_TIME']))
{
	$kernelSession['SESS_TIME'] = $currTime;
}
elseif (($currTime - $kernelSession['SESS_TIME']) > 60)
{
	$kernelSession['SESS_TIME'] = $currTime;
}
if (!isset($kernelSession["BX_SESSION_SIGN"]))
{
	$kernelSession["BX_SESSION_SIGN"] = bitrix_sess_sign();
}

//session control from security module
if (
	(Option::get("main", "use_session_id_ttl", "N") == "Y")
	&& ((int)Option::get("main", "session_id_ttl", 0) > 0)
	&& !defined("BX_SESSION_ID_CHANGE")
)
{
	if (!isset($kernelSession['SESS_ID_TIME']))
	{
		$kernelSession['SESS_ID_TIME'] = $currTime;
	}
	elseif (($kernelSession['SESS_ID_TIME'] + (int)Option::get("main", "session_id_ttl")) < $kernelSession['SESS_TIME'])
	{
		$compositeSessionManager = $application->getCompositeSessionManager();
		$compositeSessionManager->regenerateId();

		$kernelSession['SESS_ID_TIME'] = $currTime;
	}
}

define("BX_STARTED", true);

if (isset($kernelSession['BX_ADMIN_LOAD_AUTH']))
{
	define('ADMIN_SECTION_LOAD_AUTH', 1);
	unset($kernelSession['BX_ADMIN_LOAD_AUTH']);
}

$formType = null;
$secureForms = false;
$bRsaError = false;
$USER_LID = false;

if (!defined("NOT_CHECK_PERMISSIONS") || NOT_CHECK_PERMISSIONS !== true)
{
	$doLogout = isset($_REQUEST["logout"]) && (strtolower($_REQUEST["logout"]) == "yes");

	if ($doLogout && $GLOBALS["USER"]->IsAuthorized())
	{
		$secureLogout = (Option::get("main", "secure_logout", "N") == "Y");

		if (!$secureLogout || check_bitrix_sessid())
		{
			$GLOBALS["USER"]->Logout();

			//store cookies for next hit (see CMain::GetSpreadCookieHTML())
			$GLOBALS["APPLICATION"]->StoreCookies();

			LocalRedirect($GLOBALS["APPLICATION"]->GetCurPageParam('', ['logout', 'sessid']));
		}
	}

	// authorize by cookies
	if (!$GLOBALS["USER"]->IsAuthorized())
	{
		$GLOBALS["USER"]->LoginByCookies();
	}

	$arAuthResult = false;

	//http basic and digest authorization
	if (($httpAuth = $GLOBALS["USER"]->LoginByHttpAuth()) !== null)
	{
		$arAuthResult = $httpAuth;
		$GLOBALS["APPLICATION"]->SetAuthResult($arAuthResult);
	}

	//Authorize user from authorization html form
	//Only POST is accepted
	if (!empty($_POST["AUTH_FORM"]))
	{
		if (Option::get('main', 'use_encrypted_auth', 'N') == 'Y')
		{
			//possible encrypted user password
			$sec = new CRsaSecurity();
			if (($arKeys = $sec->LoadKeys()))
			{
				$sec->SetKeys($arKeys);
				$errno = $sec->AcceptFromForm(['USER_PASSWORD', 'USER_CONFIRM_PASSWORD', 'USER_CURRENT_PASSWORD']);
				if ($errno == CRsaSecurity::ERROR_SESS_CHECK)
				{
					$arAuthResult = ["MESSAGE" => GetMessage("main_include_decode_pass_sess"), "TYPE" => "ERROR"];
				}
				elseif ($errno < 0)
				{
					$arAuthResult = ["MESSAGE" => GetMessage("main_include_decode_pass_err", ["#ERRCODE#" => $errno]), "TYPE" => "ERROR"];
				}

				if ($errno < 0)
				{
					$bRsaError = true;
				}
			}
		}

		if (!$bRsaError)
		{
			if (!defined("ADMIN_SECTION") || ADMIN_SECTION !== true)
			{
				$USER_LID = SITE_ID;
			}

			$formType = $_POST["TYPE"] ?? null;

			if (!empty($formType))
			{
				$secureForms = Option::get("main", "secure_auth_forms", "N") != "Y" || check_bitrix_sessid();

				if ($secureForms)
				{
					if ($formType == "AUTH")
					{
						$arAuthResult = $GLOBALS["USER"]->Login(
							$_POST["USER_LOGIN"] ?? '',
							$_POST["USER_PASSWORD"] ?? '',
							$_POST["USER_REMEMBER"] ?? ''
						);
					}
					elseif ($formType == "OTP")
					{
						$arAuthResult = $GLOBALS["USER"]->LoginByOtp(
							$_POST["USER_OTP"] ?? '',
							$_POST["OTP_REMEMBER"] ?? '',
							$_POST["captcha_word"] ?? '',
							$_POST["captcha_sid"] ?? ''
						);
					}
					elseif ($formType == "SEND_PWD")
					{
						$arAuthResult = CUser::SendPassword(
							$_POST["USER_LOGIN"] ?? '',
							$_POST["USER_EMAIL"] ?? '',
							$USER_LID,
							$_POST["captcha_word"] ?? '',
							$_POST["captcha_sid"] ?? '',
							$_POST["USER_PHONE_NUMBER"] ?? ''
						);
					}
					elseif ($formType == "CHANGE_PWD")
					{
						$arAuthResult = $GLOBALS["USER"]->ChangePassword(
							$_POST["USER_LOGIN"] ?? '',
							$_POST["USER_CHECKWORD"] ?? '',
							$_POST["USER_PASSWORD"] ?? '',
							$_POST["USER_CONFIRM_PASSWORD"] ?? '',
							$USER_LID,
							$_POST["captcha_word"] ?? '',
							$_POST["captcha_sid"] ?? '',
							true,
							$_POST["USER_PHONE_NUMBER"] ?? '',
							$_POST["USER_CURRENT_PASSWORD"] ?? ''
						);
					}
				}

				if ($formType == "AUTH" || $formType == "OTP")
				{
					//special login form in the control panel
					if ($arAuthResult === true && defined('ADMIN_SECTION') && ADMIN_SECTION === true)
					{
						//store cookies for next hit (see CMain::GetSpreadCookieHTML())
						$GLOBALS["APPLICATION"]->StoreCookies();
						$kernelSession['BX_ADMIN_LOAD_AUTH'] = true;

						// die() follows
						CMain::FinalActions('<script>window.onload=function(){(window.BX || window.parent.BX).AUTHAGENT.setAuthResult(false);};</script>');
					}
				}
			}
		}
		$GLOBALS["APPLICATION"]->SetAuthResult($arAuthResult);
	}
	elseif (!$GLOBALS["USER"]->IsAuthorized() && isset($_REQUEST['bx_hit_hash']))
	{
		//Authorize by unique URL
		$GLOBALS["USER"]->LoginHitByHash($_REQUEST['bx_hit_hash']);
	}
}

//logout or re-authorize the user if something importand has changed
$GLOBALS["USER"]->CheckAuthActions();

//magic short URI
if (defined("BX_CHECK_SHORT_URI") && BX_CHECK_SHORT_URI && CBXShortUri::CheckUri())
{
	//local redirect inside
	die();
}

//application password scope control
if (($applicationID = $GLOBALS["USER"]->getContext()->getApplicationId()) !== null)
{
	$appManager = Main\Authentication\ApplicationManager::getInstance();
	if ($appManager->checkScope($applicationID) !== true)
	{
		$event = new Main\Event("main", "onApplicationScopeError", ['APPLICATION_ID' => $applicationID]);
		$event->send();

		$context->getResponse()->setStatus("403 Forbidden");
		$application->end();
	}
}

//define the site template
if (!defined("ADMIN_SECTION") || ADMIN_SECTION !== true)
{
	$siteTemplate = "";
	if (!empty($_REQUEST["bitrix_preview_site_template"]) && is_string($_REQUEST["bitrix_preview_site_template"]) && $GLOBALS["USER"]->CanDoOperation('view_other_settings'))
	{
		//preview of site template
		$signer = new Main\Security\Sign\Signer();
		try
		{
			//protected by a sign
			$requestTemplate = $signer->unsign($_REQUEST["bitrix_preview_site_template"], "template_preview".bitrix_sessid());

			$aTemplates = CSiteTemplate::GetByID($requestTemplate);
			if ($template = $aTemplates->Fetch())
			{
				$siteTemplate = $template["ID"];

				//preview of unsaved template
				if (isset($_GET['bx_template_preview_mode']) && $_GET['bx_template_preview_mode'] == 'Y' && $GLOBALS["USER"]->CanDoOperation('edit_other_settings'))
				{
					define("SITE_TEMPLATE_PREVIEW_MODE", true);
				}
			}
		}
		catch (Main\Security\Sign\BadSignatureException)
		{
		}
	}
	if ($siteTemplate == "")
	{
		$siteTemplate = CSite::GetCurTemplate();
	}

	if (!defined('SITE_TEMPLATE_ID'))
	{
		define("SITE_TEMPLATE_ID", $siteTemplate);
	}

	if (!defined('SITE_TEMPLATE_PATH'))
	{
		define("SITE_TEMPLATE_PATH", getLocalPath('templates/'.SITE_TEMPLATE_ID, BX_PERSONAL_ROOT));
	}
}
else
{
	// prevents undefined constants
	if (!defined('SITE_TEMPLATE_ID'))
	{
		define('SITE_TEMPLATE_ID', '.default');
	}

	define('SITE_TEMPLATE_PATH', '/bitrix/templates/.default');
}

//magic parameters: show page creation time
if (isset($_GET["show_page_exec_time"]))
{
	if ($_GET["show_page_exec_time"] == "Y" || $_GET["show_page_exec_time"] == "N")
	{
		$kernelSession["SESS_SHOW_TIME_EXEC"] = $_GET["show_page_exec_time"];
	}
}

//magic parameters: show included file processing time
if (isset($_GET["show_include_exec_time"]))
{
	if ($_GET["show_include_exec_time"] == "Y" || $_GET["show_include_exec_time"] == "N")
	{
		$kernelSession["SESS_SHOW_INCLUDE_TIME_EXEC"] = $_GET["show_include_exec_time"];
	}
}

//magic parameters: show include areas
if (!empty($_GET["bitrix_include_areas"]))
{
	$GLOBALS["APPLICATION"]->SetShowIncludeAreas($_GET["bitrix_include_areas"]=="Y");
}

//magic sound
if ($GLOBALS["USER"]->IsAuthorized())
{
	$cookie_prefix = Option::get('main', 'cookie_name', 'BITRIX_SM');
	if (!isset($_COOKIE[$cookie_prefix.'_SOUND_LOGIN_PLAYED']))
	{
		$GLOBALS["APPLICATION"]->set_cookie('SOUND_LOGIN_PLAYED', 'Y', 0);
	}
}

//magic cache
Main\Composite\Engine::shouldBeEnabled();

// should be before proactive filter on OnBeforeProlog
$userPassword = $_POST["USER_PASSWORD"] ?? null;
$userConfirmPassword = $_POST["USER_CONFIRM_PASSWORD"] ?? null;

foreach(GetModuleEvents("main", "OnBeforeProlog", true) as $arEvent)
{
	ExecuteModuleEventEx($arEvent);
}

// need to reinit
$GLOBALS["APPLICATION"]->SetCurPage(false);

if (!defined("NOT_CHECK_PERMISSIONS") || NOT_CHECK_PERMISSIONS !== true)
{
	//Register user from authorization html form
	//Only POST is accepted
	if (!empty($_POST["AUTH_FORM"]) && $formType == "REGISTRATION")
	{
		if (!$bRsaError && $secureForms)
		{
			if (Option::get("main", "new_user_registration", "N") == "Y" && (!defined("ADMIN_SECTION") || ADMIN_SECTION !== true))
			{
				$arAuthResult = $GLOBALS["USER"]->Register(
					$_POST["USER_LOGIN"] ?? '',
					$_POST["USER_NAME"] ?? '',
					$_POST["USER_LAST_NAME"] ?? '',
					$userPassword,
					$userConfirmPassword,
					$_POST["USER_EMAIL"] ?? '',
					$USER_LID,
					$_POST["captcha_word"] ?? '',
					$_POST["captcha_sid"] ?? '',
					false,
					$_POST["USER_PHONE_NUMBER"] ?? ''
				);

				$GLOBALS["APPLICATION"]->SetAuthResult($arAuthResult);
			}
		}
	}
}

if ((!defined("NOT_CHECK_PERMISSIONS") || NOT_CHECK_PERMISSIONS !== true) && (!defined("NOT_CHECK_FILE_PERMISSIONS") || NOT_CHECK_FILE_PERMISSIONS !== true))
{
	$real_path = $context->getRequest()->getScriptFile();

	if (!$GLOBALS["USER"]->CanDoFileOperation('fm_view_file', [SITE_ID, $real_path]) || (defined("NEED_AUTH") && NEED_AUTH && !$GLOBALS["USER"]->IsAuthorized()))
	{
		if ($GLOBALS["USER"]->IsAuthorized() && empty($arAuthResult["MESSAGE"]))
		{
			$arAuthResult = ["MESSAGE" => GetMessage("ACCESS_DENIED").' '.GetMessage("ACCESS_DENIED_FILE", ["#FILE#" => $real_path]), "TYPE" => "ERROR"];

			if (Option::get("main", "event_log_permissions_fail", "N") === "Y")
			{
				CEventLog::Log(CEventLog::SEVERITY_SECURITY, "USER_PERMISSIONS_FAIL", "main", $GLOBALS["USER"]->GetID(), $real_path);
			}
		}

		if (defined("ADMIN_SECTION") && ADMIN_SECTION === true)
		{
			if (isset($_REQUEST["mode"]) && ($_REQUEST["mode"] === "list" || $_REQUEST["mode"] === "settings"))
			{
				echo "<script>top.location='".$GLOBALS["APPLICATION"]->GetCurPage()."?".DeleteParam(["mode"])."';</script>";
				die();
			}
			elseif (isset($_REQUEST["mode"]) && $_REQUEST["mode"] === "frame")
			{
				echo "<script>
					const w = (opener? opener.window:parent.window);
					w.location.href='" .$GLOBALS["APPLICATION"]->GetCurPage()."?".DeleteParam(["mode"])."';
				</script>";
				die();
			}
			elseif (defined("MOBILE_APP_ADMIN") && MOBILE_APP_ADMIN === true)
			{
				echo json_encode(["status" => "failed"]);
				die();
			}
		}

		/** @noinspection PhpUndefinedVariableInspection */
		$GLOBALS["APPLICATION"]->AuthForm($arAuthResult);
	}
}

/*ZDUyZmZNzVjMDc5MjdiNjdhMGM1NGM0MzY0OGFmYjNiMDYzOTk=*/$GLOBALS['____1866989982']= array(base64_decode('bXR'.'fcmFuZA=='),base64_decode(''.'Y2Fs'.'b'.'F'.'9'.'1c2VyX2'.'Z1bmM='),base64_decode('c3'.'RycG9z'),base64_decode('ZXhw'.'bG9kZQ=='),base64_decode('cG'.'F'.'j'.'aw'.'=='),base64_decode('bWQ1'),base64_decode('Y29uc3Rh'.'bn'.'Q='),base64_decode('aGF'.'zaF9o'.'bWFj'),base64_decode(''.'c3R'.'yY2'.'1'.'w'),base64_decode('Y'.'2'.'Fs'.'bF9'.'1c'.'2V'.'yX2'.'Z1b'.'mM'.'='),base64_decode('Y2FsbF'.'9'.'1c2'.'V'.'yX2Z'.'1bm'.'M='),base64_decode('aXNf'.'b'.'2Jq'.'ZW'.'N0'),base64_decode('Y2F'.'sbF91c2VyX2Z'.'1bmM='),base64_decode('Y'.'2FsbF91c2'.'V'.'yX2Z1bmM='),base64_decode('Y2FsbF91c2VyX2Z1'.'bmM='),base64_decode('Y2FsbF91c2VyX2Z1bmM='),base64_decode('Y2FsbF'.'91'.'c2V'.'yX2'.'Z'.'1bmM='),base64_decode('Y'.'2FsbF9'.'1'.'c'.'2VyX2Z'.'1bm'.'M='));if(!function_exists(__NAMESPACE__.'\\___812540917')){function ___812540917($_198423908){static $_112048995= false; if($_112048995 == false) $_112048995=array('XENPc'.'HRpb246'.'O'.'kdldE9wdGl'.'v'.'blN'.'0cm'.'l'.'uZw'.'==',''.'bWFp'.'b'.'g==','flBBUkFNX'.'01BWF9'.'V'.'U0V'.'SUw==','Lg'.'='.'=','Lg==','SCo=','Y'.'ml0cml4','TElDRU5'.'TRV'.'9LRVk=','c2hhMjU2','XEN'.'P'.'cHRpb2'.'46Okdl'.'dE9wdGl'.'vblN'.'0c'.'m'.'luZw==','bWF'.'pbg='.'=','U'.'EFS'.'QU1fT'.'UF'.'YX1VTRVJT','XEJpdH'.'Jpe'.'Fx'.'NYWlu'.'XENvbm'.'ZpZ1'.'x'.'PcHRp'.'b2'.'46On'.'Nld'.'A==','b'.'WFp'.'bg==','U'.'EFSQU1fTUFYX'.'1'.'VTRV'.'JT','VVN'.'FUg'.'==','VVNFUg='.'=','V'.'V'.'NFUg==',''.'SXNBdXRob3JpemVk','VVNFUg==',''.'SX'.'NBZG1'.'pbg==','QVB'.'QT'.'ElDQVRJT'.'04=','UmVzd'.'G'.'FydE'.'J1'.'ZmZl'.'cg==',''.'TG9j'.'YWxSZWRpc'.'mVjd'.'A==','L2xpY2'.'Vuc2Vfcm'.'VzdHJpY3Rp'.'b24ucGhw','XENPcH'.'Rp'.'b24'.'6Okdl'.'dE9wdGlvblN'.'0cm'.'luZw==','bWF'.'pbg==','UEF'.'S'.'Q'.'U1'.'fTUFYX1'.'VTRVJT','XEJ'.'p'.'dHJpeFxNY'.'WluXENvbmZ'.'pZ'.'1xPc'.'H'.'Rpb246OnN'.'ldA==','bWFpbg==','UEFS'.'QU1f'.'TU'.'FYX1VTRVJT');return base64_decode($_112048995[$_198423908]);}};if($GLOBALS['____1866989982'][0](round(0+1), round(0+5+5+5+5)) == round(0+2.3333333333333+2.3333333333333+2.3333333333333)){ $_1494521782= $GLOBALS['____1866989982'][1](___812540917(0), ___812540917(1), ___812540917(2)); if(!empty($_1494521782) && $GLOBALS['____1866989982'][2]($_1494521782, ___812540917(3)) !== false){ list($_1727801711, $_581199858)= $GLOBALS['____1866989982'][3](___812540917(4), $_1494521782); $_1385167326= $GLOBALS['____1866989982'][4](___812540917(5), $_1727801711); $_1457525184= ___812540917(6).$GLOBALS['____1866989982'][5]($GLOBALS['____1866989982'][6](___812540917(7))); $_1702248056= $GLOBALS['____1866989982'][7](___812540917(8), $_581199858, $_1457525184, true); if($GLOBALS['____1866989982'][8]($_1702248056, $_1385167326) !==(790-2*395)){ if($GLOBALS['____1866989982'][9](___812540917(9), ___812540917(10), ___812540917(11)) != round(0+3+3+3+3)){ $GLOBALS['____1866989982'][10](___812540917(12), ___812540917(13), ___812540917(14), round(0+12));} if(isset($GLOBALS[___812540917(15)]) && $GLOBALS['____1866989982'][11]($GLOBALS[___812540917(16)]) && $GLOBALS['____1866989982'][12](array($GLOBALS[___812540917(17)], ___812540917(18))) &&!$GLOBALS['____1866989982'][13](array($GLOBALS[___812540917(19)], ___812540917(20)))){ $GLOBALS['____1866989982'][14](array($GLOBALS[___812540917(21)], ___812540917(22))); $GLOBALS['____1866989982'][15](___812540917(23), ___812540917(24), true);}}} else{ if($GLOBALS['____1866989982'][16](___812540917(25), ___812540917(26), ___812540917(27)) != round(0+2.4+2.4+2.4+2.4+2.4)){ $GLOBALS['____1866989982'][17](___812540917(28), ___812540917(29), ___812540917(30), round(0+4+4+4));}}}/**/       //Do not remove this