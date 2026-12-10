CREATE TABLE b_pull_stack (
	ID int(18) not null auto_increment,
	CHANNEL_ID varchar(50) not null,
	MESSAGE text not null,
	DATE_CREATE datetime not null,
	PRIMARY KEY (ID),
	KEY IX_PULL_STACK_CID (CHANNEL_ID),
	KEY IX_PULL_STACK_D (DATE_CREATE)
);

CREATE TABLE b_pull_channel (
	ID int(18) not null auto_increment,
	USER_ID int(18) not null,
	CHANNEL_TYPE varchar(255) null,
	CHANNEL_ID varchar(50) not null,
	CHANNEL_PUBLIC_ID varchar(50) null,
	LAST_ID int(18) null,
	DATE_CREATE datetime not null,
	PRIMARY KEY (ID),
	UNIQUE IX_PULL_CN_UID (USER_ID, CHANNEL_TYPE),
	KEY IX_PULL_CN_CID (CHANNEL_ID),
	KEY IX_PULL_CN_CPID (CHANNEL_PUBLIC_ID),
	KEY IX_PULL_CN_D (DATE_CREATE)
);

CREATE TABLE b_pull_push (
	ID int(18) not null auto_increment,
	USER_ID int(18) not null,
	DEVICE_TYPE varchar(50) null,
	APP_ID varchar(50) null,
	UNIQUE_HASH varchar(50) null,
	DEVICE_ID varchar(255) null,
	DEVICE_NAME varchar(50) null,
	DEVICE_TOKEN varchar(255) default '' not null,
	VOIP_TYPE varchar(50) null,
	VOIP_TOKEN varchar(255) null,
	TIME_ZONE_ID varchar(64) null,
	TIME_ZONE_OFFSET_MINUTES smallint null,
	TIME_ZONE_RECEIVED_AT datetime null,
	DATE_CREATE datetime not null,
	DATE_AUTH datetime null,
	PRIMARY KEY (ID),
	KEY IX_PULL_PSH_UID (USER_ID),
	KEY IX_PULL_PSH_UH (UNIQUE_HASH),
	KEY IX_PULL_PSH_DEVICE_TOKEN (DEVICE_TOKEN),
	KEY IX_PULL_PSH_VOIP_TOKEN (VOIP_TOKEN)
);

CREATE TABLE b_pull_push_schedule (
	USER_ID int(18) NOT NULL,
	AUTO_ENABLED char(1) NOT NULL DEFAULT 'N',
	REVISION int(11) NOT NULL DEFAULT 1,
	UPDATED_AT datetime NOT NULL,
	PRIMARY KEY (USER_ID)
);

CREATE TABLE b_pull_push_schedule_rule (
	ID int(18) NOT NULL AUTO_INCREMENT,
	USER_ID int(18) NOT NULL,
	ACTIVE char(1) NOT NULL DEFAULT 'Y',
	NAME varchar(100) NOT NULL DEFAULT '',
	ICON varchar(16) NOT NULL DEFAULT 'other',
	DAYS_MASK smallint NOT NULL,
	START_MINUTE smallint NOT NULL,
	END_MINUTE smallint NOT NULL,
	PRIMARY KEY (ID),
	KEY IX_PULL_PSR_UID_ID (USER_ID, ID)
);

CREATE TABLE b_pull_push_schedule_exception (
	USER_ID int(18) NOT NULL,
	SOURCE_ID varchar(64) NOT NULL,
	PRIMARY KEY (USER_ID, SOURCE_ID)
);

CREATE TABLE b_pull_push_schedule_vacation_claim (
	USER_ID int(18) NOT NULL,
	ABSENCE_ID int(18) NOT NULL,
	PROTOCOL_VERSION smallint NOT NULL DEFAULT 1,
	CLAIMED_AT datetime NOT NULL,
	CONFIRMED_AT datetime NULL,
	PRIMARY KEY (USER_ID, ABSENCE_ID)
);

CREATE TABLE b_pull_push_queue (
	ID int(18) not null auto_increment,
	USER_ID int(18) not null,
	TAG varchar(255) null,
	SUB_TAG varchar(255) null,
	MESSAGE text null,
	PARAMS text null,
	ADVANCED_PARAMS text null,
	BADGE int(11) null,
	DATE_CREATE datetime null,
  APP_ID VARCHAR(50) NULL,
	PRIMARY KEY (ID),
	KEY IX_PULL_PSHQ_UT (USER_ID, TAG),
	KEY IX_PULL_PSHQ_UST (USER_ID, SUB_TAG),
	KEY IX_PULL_PSHQ_DC (DATE_CREATE),
	KEY IX_PULL_PSHQ_AID (APP_ID)
);

CREATE TABLE b_pull_watch (
	ID int(18) not null auto_increment,
	USER_ID int(18) not null,
	CHANNEL_ID varchar(50) not null,
	TAG varchar(255) not null,
	DATE_CREATE datetime not null,
	PRIMARY KEY (ID),
	KEY IX_PULL_W_UT (USER_ID, TAG),
	KEY IX_PULL_W_D (DATE_CREATE),
	KEY IX_PULL_W_T (TAG)
);
