/**
 * @module im/messenger/db/update/update
 */
jn.define('im/messenger/db/update/update', (require, exports, module) => {
	const { Version } = require('im/messenger/db/update/version');

	const updateDatabase = async () => {
		const version = new Version();
		window.messengerDebug.version = version;
		window.messengerDebug.updater = version.getUpdater();

		await version.execute(1);
		await version.execute(2);
		await version.execute(3);
		await version.execute(4);
		await version.execute(5);
		await version.execute(6);
		await version.execute(7);
		await version.execute(8);
		await version.execute(9);
		await version.execute(10);
		await version.execute(11);
		await version.execute(12);
		await version.execute(13);
		await version.execute(14);
		await version.execute(15);
		await version.execute(16);
		await version.execute(17);
		await version.execute(18);
		await version.execute(19);
		await version.execute(20);
		await version.execute(21);
		await version.execute(22);
		await version.execute(23);
		await version.execute(24);
		await version.execute(25);
		await version.execute(26);
		await version.execute(27);
		await version.execute(28);
		await version.execute(29);
		await version.execute(30);
		await version.execute(31);
		await version.execute(32);
		await version.execute(33);
		await version.execute(34);
		await version.execute(35);
		await version.execute(36);
		await version.execute(37);
		await version.execute(38);
		await version.execute(39);
		await version.execute(40);
		await version.execute(41);
		await version.execute(42);
		await version.execute(43);
		await version.execute(44);
		await version.execute(45);
		await version.execute(46);
		await version.execute(47);

		return true;
	};

	module.exports = {
		updateDatabase,
	};
});
