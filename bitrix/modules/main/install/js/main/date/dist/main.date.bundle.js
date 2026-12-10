/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	function convertBitrixFormat(format) {
		if (!main_core.Type.isStringFilled(format)) {
			return '';
		}
		return format.replace('YYYY', 'Y')
		.replace('MMMM', 'F')
		.replace('MM', 'm')
		.replace('M', 'M')
		.replace('DD', 'd')
		.replace('G', 'g')
		.replace(/GG/i, 'G')
		.replace('H', 'h')
		.replace(/HH/i, 'H')
		.replace('MI', 'i')
		.replace('SS', 's')
		.replace('TT', 'A')
		.replace('T', 'a');
	}

	const formatsCache = new main_core.Cache.MemoryCache();
	function getFormat(code) {
		return formatsCache.remember(`main.date.format.${code}`, () => {
			let format = main_core.Extension.getSettings('main.date').get(`formats.${code}`);
			if (main_core.Type.isStringFilled(format) && (code === 'FORMAT_DATE' || code === 'FORMAT_DATETIME')) {
				format = convertBitrixFormat(format);
			}
			return format;
		});
	}

	let DateTimeFormat = function () {
		function DateTimeFormat() {
			babelHelpers.classCallCheck(this, DateTimeFormat);
		}
		return babelHelpers.createClass(DateTimeFormat, null, [{
			key: "isAmPmMode",
			value: function isAmPmMode(returnConst) {
				if (returnConst === true) {
					return this._getMessage('AMPM_MODE');
				}
				return this._getMessage('AMPM_MODE') !== false;
			}
		}, {
			key: "convertToUTC",
			value: function convertToUTC(date) {
				if (!main_core.Type.isDate(date)) {
					return null;
				}
				return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds()));
			}
		}, {
			key: "getNewDate",
			value: function getNewDate(timestamp) {
				return new Date(this.getBrowserTimestamp(timestamp));
			}
		}, {
			key: "getBrowserTimestamp",
			value: function getBrowserTimestamp(timestamp) {
				timestamp = parseInt(timestamp, 10);
				const browserOffset = new Date(timestamp * 1000).getTimezoneOffset() * 60;
				return (parseInt(timestamp, 10)
				+ parseInt(this._getMessage('SERVER_TZ_OFFSET')) + browserOffset) * 1000;
			}
		}, {
			key: "getServerTimestamp",
			value: function getServerTimestamp(timestamp) {
				timestamp = parseInt(timestamp, 10);
				const browserOffset = new Date(timestamp).getTimezoneOffset() * 60;
				return Math.round(timestamp / 1000 - (parseInt(this._getMessage('SERVER_TZ_OFFSET'), 10) + parseInt(browserOffset, 10)));
			}
		}, {
			key: "formatLastActivityDate",
			value: function formatLastActivityDate(timestamp, now, utc) {
				const ampm = this.isAmPmMode(true);
				const timeFormat = ampm === this.AM_PM_MODE.LOWER ? 'g:i a' : ampm === this.AM_PM_MODE.UPPER ? 'g:i A' : 'H:i';
				const format = [['tomorrow', `#01#${timeFormat}`], ['now', '#02#'], ['todayFuture', `#03#${timeFormat}`], ['yesterday', `#04#${timeFormat}`], ['-', this.convertBitrixFormat(this._getMessage('FORMAT_DATETIME')).replaceAll(':s', '')], ['s60', 'sago'], ['i60', 'iago'], ['H5', 'Hago'], ['H24', `#03#${timeFormat}`], ['d31', 'dago'], ['m12>1', 'mago'], ['m12>0', 'dago'], ['', '#05#']];
				let formattedDate = this.format(format, timestamp, now, utc);
				let match = null;
				if ((match = /^#(\d+)#(.*)/.exec(formattedDate)) != null) {
					switch (match[1]) {
						case '01':
							formattedDate = this._getMessage('FD_LAST_SEEN_TOMORROW').replace('#TIME#', match[2]);
							break;
						case '02':
							formattedDate = this._getMessage('FD_LAST_SEEN_NOW');
							break;
						case '03':
							formattedDate = this._getMessage('FD_LAST_SEEN_TODAY').replace('#TIME#', match[2]);
							break;
						case '04':
							formattedDate = this._getMessage('FD_LAST_SEEN_YESTERDAY').replace('#TIME#', match[2]);
							break;
						case '05':
							formattedDate = this._getMessage('FD_LAST_SEEN_MORE_YEAR');
							break;
						default:
							formattedDate = match[2];
							break;
					}
				}
				return formattedDate;
			}
		}, {
			key: "_getMessage",
			value: function _getMessage(message) {
				return main_core.Loc.getMessage(message);
			}
		}, {
			key: "parse",
			value: function parse(str, isUTC, formatDate, formatDatetime) {
				if (main_core.Type.isStringFilled(str)) {
					if (!formatDate) {
						formatDate = this._getMessage('FORMAT_DATE');
					}
					if (!formatDatetime) {
						formatDatetime = this._getMessage('FORMAT_DATETIME');
					}
					let regMonths = '';
					for (let i = 1; i <= 12; i++) {
						regMonths = `${regMonths}|${this._getMessage(`MON_${i}`)}`;
					}
					const expr = new RegExp(`([0-9]+|[a-z]+${regMonths})`, 'ig');
					const aDate = str.match(expr);
					let aFormat = formatDate.match(/(DD|MI|MMMM|MM|M|YYYY)/gi);
					const aDateArgs = [];
					const aFormatArgs = [];
					const aResult = {};
					if (!aDate) {
						return null;
					}
					if (aDate.length > aFormat.length) {
						aFormat = formatDatetime.match(/(DD|MI|MMMM|MM|M|YYYY|HH|H|SS|TT|T|GG|G)/gi);
					}
					for (const element of aDate) {
						if (element.trim() !== '') {
							aDateArgs[aDateArgs.length] = element;
						}
					}
					for (const element of aFormat) {
						if (element.trim() !== '') {
							aFormatArgs[aFormatArgs.length] = element;
						}
					}
					let m = aFormatArgs.indexOf('MMMM');
					if (m > 0) {
						aDateArgs[m] = this.getMonthIndex(aDateArgs[m]);
						aFormatArgs[m] = 'MM';
					} else {
						m = aFormatArgs.indexOf('M');
						if (m > 0) {
							aDateArgs[m] = this.getMonthIndex(aDateArgs[m]);
							aFormatArgs[m] = 'MM';
						}
					}
					for (const [i, aFormatArg] of aFormatArgs.entries()) {
						const k = aFormatArg.toUpperCase();
						aResult[k] = k === 'T' || k === 'TT' ? aDateArgs[i] : parseInt(aDateArgs[i], 10);
					}
					if (aResult.DD > 0 && aResult.MM > 0 && aResult.YYYY > 0) {
						const d = new Date();
						if (isUTC) {
							d.setUTCDate(1);
							d.setUTCFullYear(aResult.YYYY);
							d.setUTCMonth(aResult.MM - 1);
							d.setUTCDate(aResult.DD);
							d.setUTCHours(0, 0, 0, 0);
						} else {
							d.setDate(1);
							d.setFullYear(aResult.YYYY);
							d.setMonth(aResult.MM - 1);
							d.setDate(aResult.DD);
							d.setHours(0, 0, 0, 0);
						}
						if ((!isNaN(aResult.HH) || !isNaN(aResult.GG) || !isNaN(aResult.H) || !isNaN(aResult.G)) && !isNaN(aResult.MI)) {
							if (!isNaN(aResult.H) || !isNaN(aResult.G)) {
								const bPM = (aResult.T || aResult.TT || 'am').toUpperCase() === 'PM';
								const h = parseInt(aResult.H || aResult.G || 0, 10);
								if (bPM) {
									aResult.HH = h + (h === 12 ? 0 : 12);
								} else {
									aResult.HH = h < 12 ? h : 0;
								}
							} else {
								aResult.HH = parseInt(aResult.HH || aResult.GG || 0, 10);
							}
							if (isNaN(aResult.SS)) {
								aResult.SS = 0;
							}
							if (isUTC) {
								d.setUTCHours(aResult.HH, aResult.MI, aResult.SS);
							} else {
								d.setHours(aResult.HH, aResult.MI, aResult.SS);
							}
						}
						return d;
					}
				}
				return null;
			}
		}, {
			key: "getMonthIndex",
			value: function getMonthIndex(month) {
				const q = month.toUpperCase();
				const wordMonthCut = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
				const wordMonth = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
				for (let i = 1; i <= 12; i++) {
					if (q === this._getMessage(`MON_${i}`).toUpperCase() || q === this._getMessage(`MONTH_${i}`).toUpperCase() || q === this._getMessage(`MONTH_${i}_S`).toUpperCase() || q === wordMonthCut[i - 1].toUpperCase() || q === wordMonth[i - 1].toUpperCase()) {
						return i;
					}
				}
				return month;
			}
		}, {
			key: "format",
			value: function format(_format, timestamp, now, utc) {
				const date = main_core.Type.isDate(timestamp) ? new Date(timestamp.getTime()) : main_core.Type.isNumber(timestamp) ? new Date(timestamp * 1000) : new Date();
				const nowDate = main_core.Type.isDate(now) ? new Date(now.getTime()) : main_core.Type.isNumber(now) ? new Date(now * 1000) : new Date();
				const isUTC = Boolean(utc);
				const thisDateTimeFormat = this;
				if (main_core.Type.isArray(_format)) {
					return _formatDateInterval(_format, date, nowDate, isUTC);
				}
				if (!main_core.Type.isStringFilled(_format)) {
					return '';
				}
				const replaceMap = (_format.match(/{{([^{}]*)}}/g) || []).map(x => {
					return (x.match(/[^{}]+/) || [''])[0];
				});
				if (replaceMap.length > 0) {
					replaceMap.forEach((element, index) => {
						_format = _format.replace(`{{${element}}}`, `{{${index}}}`);
					});
				}
				const formatRegex = /\\?(sago|iago|isago|Hago|dago|mago|Yago|sdiff|idiff|Hdiff|ddiff|mdiff|Ydiff|sshort|ishort|Hshort|dshort|mshort|Yshort|yesterday|today|tommorow|tomorrow|.)/gi;
				const dateFormats = {
					d: () => {
						return getDate(date).toString().padStart(2, '0');
					},
					D: () => {
						return this._getMessage(`DOW_${getDay(date)}`);
					},
					j: () => {
						return getDate(date);
					},
					l: () => {
						return this._getMessage(`DAY_OF_WEEK_${getDay(date)}`);
					},
					N: () => {
						return getDay(date) || 7;
					},
					S: () => {
						if (getDate(date) % 10 == 1 && getDate(date) != 11) {
							return 'st';
						}
						if (getDate(date) % 10 == 2 && getDate(date) != 12) {
							return 'nd';
						}
						if (getDate(date) % 10 == 3 && getDate(date) != 13) {
							return 'rd';
						}
						return 'th';
					},
					w: () => {
						return getDay(date);
					},
					z: () => {
						const firstDay = new Date(getFullYear(date), 0, 1);
						const currentDay = new Date(getFullYear(date), getMonth(date), getDate(date));
						return Math.ceil((currentDay - firstDay) / (24 * 3600 * 1000));
					},
					W: () => {
						const newDate = new Date(date.getTime());
						const dayNumber = (getDay(date) + 6) % 7;
						setDate(newDate, getDate(newDate) - dayNumber + 3);
						const firstThursday = newDate.getTime();
						setMonth(newDate, 0, 1);
						if (getDay(newDate) != 4) {
							setMonth(newDate, 0, 1 + (4 - getDay(newDate) + 7) % 7);
						}
						const weekNumber = 1 + Math.ceil((firstThursday - newDate) / (7 * 24 * 3600 * 1000));
						return weekNumber.toString().padStart(2, '0');
					},
					F: () => {
						return this._getMessage(`MONTH_${getMonth(date) + 1}_S`);
					},
					f: () => {
						return this._getMessage(`MONTH_${getMonth(date) + 1}`);
					},
					m: () => {
						return (getMonth(date) + 1).toString().padStart(2, '0');
					},
					M: () => {
						return this._getMessage(`MON_${getMonth(date) + 1}`);
					},
					n: () => {
						return getMonth(date) + 1;
					},
					t: () => {
						const lastMonthDay = isUTC ? new Date(Date.UTC(getFullYear(date), getMonth(date) + 1, 0)) : new Date(getFullYear(date), getMonth(date) + 1, 0);
						return getDate(lastMonthDay);
					},
					L: () => {
						const year = getFullYear(date);
						return year % 4 == 0 && year % 100 != 0 || year % 400 == 0 ? 1 : 0;
					},
					o: () => {
						const correctDate = new Date(date.getTime());
						setDate(correctDate, getDate(correctDate) - (getDay(date) + 6) % 7 + 3);
						return getFullYear(correctDate);
					},
					Y: () => {
						return getFullYear(date);
					},
					y: () => {
						return getFullYear(date).toString().slice(2);
					},
					a: () => {
						return getHours(date) > 11 ? 'pm' : 'am';
					},
					A: () => {
						return getHours(date) > 11 ? 'PM' : 'AM';
					},
					B: () => {
						const swatch = (date.getUTCHours() + 1) % 24 + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
						return Math.floor(swatch * 1000 / 24).toString().padStart(3, '0');
					},
					g: () => {
						return getHours(date) % 12 || 12;
					},
					G: () => {
						return getHours(date);
					},
					h: () => {
						return (getHours(date) % 12 || 12).toString().padStart(2, '0');
					},
					H: () => {
						return getHours(date).toString().padStart(2, '0');
					},
					i: () => {
						return getMinutes(date).toString().padStart(2, '0');
					},
					s: () => {
						return getSeconds(date).toString().padStart(2, '0');
					},
					u: () => {
						return (getMilliseconds(date) * 1000).toString().padStart(6, '0');
					},
					e: () => {
						if (isUTC) {
							return 'UTC';
						}
						return '';
					},
					I: () => {
						if (isUTC) {
							return 0;
						}
						const firstJanuary = new Date(getFullYear(date), 0, 1);
						const firstJanuaryUTC = Date.UTC(getFullYear(date), 0, 1);
						const firstJuly = new Date(getFullYear(date), 6, 0);
						const firstJulyUTC = Date.UTC(getFullYear(date), 6, 0);
						return 0 + (firstJanuary - firstJanuaryUTC !== firstJuly - firstJulyUTC);
					},
					O: () => {
						if (isUTC) {
							return '+0000';
						}
						const timezoneOffset = date.getTimezoneOffset();
						const timezoneOffsetAbs = Math.abs(timezoneOffset);
						return (timezoneOffset > 0 ? '-' : '+') + (Math.floor(timezoneOffsetAbs / 60) * 100 + timezoneOffsetAbs % 60).toString().padStart(4, '0');
					},
					P() {
						if (isUTC) {
							return '+00:00';
						}
						const difference = this.O();
						return `${difference.slice(0, 3)}:${difference.slice(3)}`;
					},
					Z: () => {
						if (isUTC) {
							return 0;
						}
						return -date.getTimezoneOffset() * 60;
					},
					c: () => {
						return 'Y-m-d\\TH:i:sP'.replace(formatRegex, _replaceDateFormat);
					},
					r: () => {
						return 'D, d M Y H:i:s O'.replace(formatRegex, _replaceDateFormat);
					},
					U: () => {
						return Math.floor(date.getTime() / 1000);
					},
					sago: () => {
						return _formatDateMessage(intval((nowDate - date) / 1000), {
							0: 'FD_SECOND_AGO_0',
							1: 'FD_SECOND_AGO_1',
							'10_20': 'FD_SECOND_AGO_10_20',
							MOD_1: 'FD_SECOND_AGO_MOD_1',
							MOD_2_4: 'FD_SECOND_AGO_MOD_2_4',
							MOD_OTHER: 'FD_SECOND_AGO_MOD_OTHER'
						});
					},
					sdiff: () => {
						return _formatDateMessage(intval((nowDate - date) / 1000), {
							0: 'FD_SECOND_DIFF_0',
							1: 'FD_SECOND_DIFF_1',
							'10_20': 'FD_SECOND_DIFF_10_20',
							MOD_1: 'FD_SECOND_DIFF_MOD_1',
							MOD_2_4: 'FD_SECOND_DIFF_MOD_2_4',
							MOD_OTHER: 'FD_SECOND_DIFF_MOD_OTHER'
						});
					},
					sshort: () => {
						return this._getMessage('FD_SECOND_SHORT').replaceAll('#VALUE#', intval((nowDate - date) / 1000));
					},
					iago: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 1000), {
							0: 'FD_MINUTE_AGO_0',
							1: 'FD_MINUTE_AGO_1',
							'10_20': 'FD_MINUTE_AGO_10_20',
							MOD_1: 'FD_MINUTE_AGO_MOD_1',
							MOD_2_4: 'FD_MINUTE_AGO_MOD_2_4',
							MOD_OTHER: 'FD_MINUTE_AGO_MOD_OTHER'
						});
					},
					idiff: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 1000), {
							0: 'FD_MINUTE_DIFF_0',
							1: 'FD_MINUTE_DIFF_1',
							'10_20': 'FD_MINUTE_DIFF_10_20',
							MOD_1: 'FD_MINUTE_DIFF_MOD_1',
							MOD_2_4: 'FD_MINUTE_DIFF_MOD_2_4',
							MOD_OTHER: 'FD_MINUTE_DIFF_MOD_OTHER'
						});
					},
					isago: () => {
						const minutesAgo = intval((nowDate - date) / 60 / 1000);
						let result = _formatDateMessage(minutesAgo, {
							0: 'FD_MINUTE_0',
							1: 'FD_MINUTE_1',
							'10_20': 'FD_MINUTE_10_20',
							MOD_1: 'FD_MINUTE_MOD_1',
							MOD_2_4: 'FD_MINUTE_MOD_2_4',
							MOD_OTHER: 'FD_MINUTE_MOD_OTHER'
						});
						result += ' ';
						const secondsAgo = intval((nowDate - date) / 1000) - minutesAgo * 60;
						result += _formatDateMessage(secondsAgo, {
							0: 'FD_SECOND_AGO_0',
							1: 'FD_SECOND_AGO_1',
							'10_20': 'FD_SECOND_AGO_10_20',
							MOD_1: 'FD_SECOND_AGO_MOD_1',
							MOD_2_4: 'FD_SECOND_AGO_MOD_2_4',
							MOD_OTHER: 'FD_SECOND_AGO_MOD_OTHER'
						});
						return result;
					},
					ishort: () => {
						return this._getMessage('FD_MINUTE_SHORT').replaceAll('#VALUE#', intval((nowDate - date) / 60 / 1000));
					},
					Hago: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 1000), {
							0: 'FD_HOUR_AGO_0',
							1: 'FD_HOUR_AGO_1',
							'10_20': 'FD_HOUR_AGO_10_20',
							MOD_1: 'FD_HOUR_AGO_MOD_1',
							MOD_2_4: 'FD_HOUR_AGO_MOD_2_4',
							MOD_OTHER: 'FD_HOUR_AGO_MOD_OTHER'
						});
					},
					Hdiff: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 1000), {
							0: 'FD_HOUR_DIFF_0',
							1: 'FD_HOUR_DIFF_1',
							'10_20': 'FD_HOUR_DIFF_10_20',
							MOD_1: 'FD_HOUR_DIFF_MOD_1',
							MOD_2_4: 'FD_HOUR_DIFF_MOD_2_4',
							MOD_OTHER: 'FD_HOUR_DIFF_MOD_OTHER'
						});
					},
					Hshort: () => {
						return this._getMessage('FD_HOUR_SHORT').replaceAll('#VALUE#', intval((nowDate - date) / 60 / 60 / 1000));
					},
					yesterday: () => {
						return this._getMessage('FD_YESTERDAY');
					},
					today: () => {
						return this._getMessage('FD_TODAY');
					},
					tommorow: () => {
						return this._getMessage('FD_TOMORROW');
					},
					tomorrow: () => {
						return this._getMessage('FD_TOMORROW');
					},
					dago: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 24 / 1000), {
							0: 'FD_DAY_AGO_0',
							1: 'FD_DAY_AGO_1',
							'10_20': 'FD_DAY_AGO_10_20',
							MOD_1: 'FD_DAY_AGO_MOD_1',
							MOD_2_4: 'FD_DAY_AGO_MOD_2_4',
							MOD_OTHER: 'FD_DAY_AGO_MOD_OTHER'
						});
					},
					ddiff: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 24 / 1000), {
							0: 'FD_DAY_DIFF_0',
							1: 'FD_DAY_DIFF_1',
							'10_20': 'FD_DAY_DIFF_10_20',
							MOD_1: 'FD_DAY_DIFF_MOD_1',
							MOD_2_4: 'FD_DAY_DIFF_MOD_2_4',
							MOD_OTHER: 'FD_DAY_DIFF_MOD_OTHER'
						});
					},
					dshort: () => {
						return this._getMessage('FD_DAY_SHORT').replaceAll('#VALUE#', intval((nowDate - date) / 60 / 60 / 24 / 1000));
					},
					mago: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 24 / 31 / 1000), {
							0: 'FD_MONTH_AGO_0',
							1: 'FD_MONTH_AGO_1',
							'10_20': 'FD_MONTH_AGO_10_20',
							MOD_1: 'FD_MONTH_AGO_MOD_1',
							MOD_2_4: 'FD_MONTH_AGO_MOD_2_4',
							MOD_OTHER: 'FD_MONTH_AGO_MOD_OTHER'
						});
					},
					mdiff: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 24 / 31 / 1000), {
							0: 'FD_MONTH_DIFF_0',
							1: 'FD_MONTH_DIFF_1',
							'10_20': 'FD_MONTH_DIFF_10_20',
							MOD_1: 'FD_MONTH_DIFF_MOD_1',
							MOD_2_4: 'FD_MONTH_DIFF_MOD_2_4',
							MOD_OTHER: 'FD_MONTH_DIFF_MOD_OTHER'
						});
					},
					mshort: () => {
						return this._getMessage('FD_MONTH_SHORT').replaceAll('#VALUE#', intval((nowDate - date) / 60 / 60 / 24 / 31 / 1000));
					},
					Yago: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 24 / 365 / 1000), {
							0: 'FD_YEARS_AGO_0',
							1: 'FD_YEARS_AGO_1',
							'10_20': 'FD_YEARS_AGO_10_20',
							MOD_1: 'FD_YEARS_AGO_MOD_1',
							MOD_2_4: 'FD_YEARS_AGO_MOD_2_4',
							MOD_OTHER: 'FD_YEARS_AGO_MOD_OTHER'
						});
					},
					Ydiff: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 24 / 365 / 1000), {
							0: 'FD_YEARS_DIFF_0',
							1: 'FD_YEARS_DIFF_1',
							'10_20': 'FD_YEARS_DIFF_10_20',
							MOD_1: 'FD_YEARS_DIFF_MOD_1',
							MOD_2_4: 'FD_YEARS_DIFF_MOD_2_4',
							MOD_OTHER: 'FD_YEARS_DIFF_MOD_OTHER'
						});
					},
					Yshort: () => {
						return _formatDateMessage(intval((nowDate - date) / 60 / 60 / 24 / 365 / 1000), {
							0: 'FD_YEARS_SHORT_0',
							1: 'FD_YEARS_SHORT_1',
							'10_20': 'FD_YEARS_SHORT_10_20',
							MOD_1: 'FD_YEARS_SHORT_MOD_1',
							MOD_2_4: 'FD_YEARS_SHORT_MOD_2_4',
							MOD_OTHER: 'FD_YEARS_SHORT_MOD_OTHER'
						});
					},
					x: () => {
						const ampm = this.isAmPmMode(true);
						const timeFormat = ampm === this.AM_PM_MODE.LOWER ? 'g:i a' : ampm === this.AM_PM_MODE.UPPER ? 'g:i A' : 'H:i';
						return this.format([['tomorrow', `tomorrow, ${timeFormat}`], ['-', this.convertBitrixFormat(this._getMessage('FORMAT_DATETIME')).replaceAll(':s', '')], ['s', 'sago'], ['i', 'iago'], ['today', `today, ${timeFormat}`], ['yesterday', `yesterday, ${timeFormat}`], ['', this.convertBitrixFormat(this._getMessage('FORMAT_DATETIME')).replaceAll(':s', '')]], date, nowDate, isUTC);
					},
					X: () => {
						const ampm = this.isAmPmMode(true);
						const timeFormat = ampm === this.AM_PM_MODE.LOWER ? 'g:i a' : ampm === this.AM_PM_MODE.UPPER ? 'g:i A' : 'H:i';
						const day = this.format([['tomorrow', 'tomorrow'], ['-', this.convertBitrixFormat(this._getMessage('FORMAT_DATE'))], ['today', 'today'], ['yesterday', 'yesterday'], ['', this.convertBitrixFormat(this._getMessage('FORMAT_DATE'))]], date, nowDate, isUTC);
						const time = this.format([['tomorrow', timeFormat], ['today', timeFormat], ['yesterday', timeFormat], ['', '']], date, nowDate, isUTC);
						if (time.length > 0) {
							return this._getMessage('FD_DAY_AT_TIME').replaceAll('#DAY#', day).replaceAll('#TIME#', time);
						}
						return day;
					},
					Q: () => {
						const daysAgo = intval((nowDate - date) / 60 / 60 / 24 / 1000);
						if (daysAgo == 0) {
							return this._getMessage('FD_DAY_DIFF_1').replaceAll('#VALUE#', 1);
						}
						return this.format([['d', 'ddiff'], ['m', 'mdiff'], ['', 'Ydiff']], date, nowDate);
					}
				};
				let cutZeroTime = false;
				if (_format[0] && _format[0] == '^') {
					cutZeroTime = true;
					_format = _format.slice(1);
				}
				let result = _format.replace(formatRegex, _replaceDateFormat);
				if (cutZeroTime) {
					result = result.replaceAll(/\s*00:00:00\s*/g, '').replaceAll(/(\d\d:\d\d)(:00)/g, '$1').replaceAll(/(\s*00:00\s*)(?!:)/g, '');
				}
				if (replaceMap.length > 0) {
					replaceMap.forEach((element, index) => {
						result = result.replace(`{{${index}}}`, element);
					});
				}
				return result;
				function _formatDateInterval(formats, date, nowDate, isUTC) {
					const secondsAgo = intval((nowDate - date) / 1000);
					for (const format_ of formats) {
						const formatInterval = format_[0];
						const formatValue = format_[1];
						let match = null;
						if (formatInterval == 's') {
							if (secondsAgo < 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if ((match = /^s(\d+)>?(\d+)?/.exec(formatInterval)) != null) {
							if (match[1] && match[2]) {
								if (secondsAgo < match[1] && secondsAgo > match[2]) {
									return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
								}
							} else if (secondsAgo < match[1]) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'i') {
							if (secondsAgo < 60 * 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if ((match = /^i(\d+)>?(\d+)?/.exec(formatInterval)) != null) {
							if (match[1] && match[2]) {
								if (secondsAgo < match[1] * 60 && secondsAgo > match[2] * 60) {
									return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
								}
							} else if (secondsAgo < match[1] * 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'H') {
							if (secondsAgo < 24 * 60 * 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if ((match = /^H(\d+)>?(\d+)?/.exec(formatInterval)) != null) {
							if (match[1] && match[2]) {
								if (secondsAgo < match[1] * 60 * 60 && secondsAgo > match[2] * 60 * 60) {
									return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
								}
							} else if (secondsAgo < match[1] * 60 * 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'd') {
							if (secondsAgo < 31 * 24 * 60 * 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if ((match = /^d(\d+)>?(\d+)?/.exec(formatInterval)) != null) {
							if (match[1] && match[2]) {
								if (secondsAgo < match[1] * 24 * 60 * 60 && secondsAgo > match[2] * 24 * 60 * 60) {
									return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
								}
							} else if (secondsAgo < match[1] * 24 * 60 * 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'm') {
							if (secondsAgo < 365 * 24 * 60 * 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if ((match = /^m(\d+)>?(\d+)?/.exec(formatInterval)) != null) {
							if (match[1] && match[2]) {
								if (secondsAgo < match[1] * 31 * 24 * 60 * 60 && secondsAgo > match[2] * 31 * 24 * 60 * 60) {
									return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
								}
							} else if (secondsAgo < match[1] * 31 * 24 * 60 * 60) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'now') {
							if (date.getTime() == nowDate.getTime()) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'today') {
							const year = getFullYear(nowDate);
							const month = getMonth(nowDate);
							const day = getDate(nowDate);
							const todayStart = isUTC ? new Date(Date.UTC(year, month, day, 0, 0, 0, 0)) : new Date(year, month, day, 0, 0, 0, 0);
							const todayEnd = isUTC ? new Date(Date.UTC(year, month, day + 1, 0, 0, 0, 0)) : new Date(year, month, day + 1, 0, 0, 0, 0);
							if (date >= todayStart && date < todayEnd) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'todayFuture') {
							const year = getFullYear(nowDate);
							const month = getMonth(nowDate);
							const day = getDate(nowDate);
							const todayStart = nowDate.getTime();
							const todayEnd = isUTC ? new Date(Date.UTC(year, month, day + 1, 0, 0, 0, 0)) : new Date(year, month, day + 1, 0, 0, 0, 0);
							if (date >= todayStart && date < todayEnd) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'yesterday') {
							const year = getFullYear(nowDate);
							const month = getMonth(nowDate);
							const day = getDate(nowDate);
							const yesterdayStart = isUTC ? new Date(Date.UTC(year, month, day - 1, 0, 0, 0, 0)) : new Date(year, month, day - 1, 0, 0, 0, 0);
							const yesterdayEnd = isUTC ? new Date(Date.UTC(year, month, day, 0, 0, 0, 0)) : new Date(year, month, day, 0, 0, 0, 0);
							if (date >= yesterdayStart && date < yesterdayEnd) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == 'tommorow' || formatInterval == 'tomorrow') {
							const year = getFullYear(nowDate);
							const month = getMonth(nowDate);
							const day = getDate(nowDate);
							const tomorrowStart = isUTC ? new Date(Date.UTC(year, month, day + 1, 0, 0, 0, 0)) : new Date(year, month, day + 1, 0, 0, 0, 0);
							const tomorrowEnd = isUTC ? new Date(Date.UTC(year, month, day + 2, 0, 0, 0, 0)) : new Date(year, month, day + 2, 0, 0, 0, 0);
							if (date >= tomorrowStart && date < tomorrowEnd) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						} else if (formatInterval == '-') {
							if (secondsAgo < 0) {
								return thisDateTimeFormat.format(formatValue, date, nowDate, isUTC);
							}
						}
					}
					return formats.length > 0 ? thisDateTimeFormat.format(formats[formats.length - 1][1], date, nowDate, isUTC) : '';
				}
				function getFullYear(date) {
					return isUTC ? date.getUTCFullYear() : date.getFullYear();
				}
				function getDate(date) {
					return isUTC ? date.getUTCDate() : date.getDate();
				}
				function getMonth(date) {
					return isUTC ? date.getUTCMonth() : date.getMonth();
				}
				function getHours(date) {
					return isUTC ? date.getUTCHours() : date.getHours();
				}
				function getMinutes(date) {
					return isUTC ? date.getUTCMinutes() : date.getMinutes();
				}
				function getSeconds(date) {
					return isUTC ? date.getUTCSeconds() : date.getSeconds();
				}
				function getMilliseconds(date) {
					return isUTC ? date.getUTCMilliseconds() : date.getMilliseconds();
				}
				function getDay(date) {
					return isUTC ? date.getUTCDay() : date.getDay();
				}
				function setDate(date, dayValue) {
					return isUTC ? date.setUTCDate(dayValue) : date.setDate(dayValue);
				}
				function setMonth(date, monthValue, dayValue) {
					return isUTC ? date.setUTCMonth(monthValue, dayValue) : date.setMonth(monthValue, dayValue);
				}
				function _formatDateMessage(value, messages) {
					const val = value < 100 ? Math.abs(value) : Math.abs(value % 100);
					const dec = val % 10;
					let message = '';
					if (val == 0) {
						message = thisDateTimeFormat._getMessage(messages['0']);
					} else if (val == 1) {
						message = thisDateTimeFormat._getMessage(messages['1']);
					} else if (val >= 10 && val <= 20) {
						message = thisDateTimeFormat._getMessage(messages['10_20']);
					} else if (dec == 1) {
						message = thisDateTimeFormat._getMessage(messages.MOD_1);
					} else if (dec >= 2 && dec <= 4) {
						message = thisDateTimeFormat._getMessage(messages.MOD_2_4);
					} else {
						message = thisDateTimeFormat._getMessage(messages.MOD_OTHER);
					}
					return message.replaceAll('#VALUE#', value);
				}
				function _replaceDateFormat(match, matchFull) {
					if (dateFormats[match]) {
						return dateFormats[match]();
					}
					return matchFull;
				}
				function intval(number) {
					return number >= 0 ? Math.floor(number) : Math.ceil(number);
				}
			}
		}]);
	}();
	babelHelpers.defineProperty(DateTimeFormat, "AM_PM_MODE", {
		UPPER: 1,
		LOWER: 2,
		NONE: false
	});
	babelHelpers.defineProperty(DateTimeFormat, "convertBitrixFormat", convertBitrixFormat);
	babelHelpers.defineProperty(DateTimeFormat, "getFormat", getFormat);

	const cache = new main_core.Cache.MemoryCache();
	const Offset = {
		get SERVER_TO_UTC() {
			return cache.remember('SERVER_TO_UTC', () => {
				return main_core.Text.toInteger(main_core.Loc.getMessage('SERVER_TZ_OFFSET'));
			});
		},
		get USER_TO_SERVER() {
			return cache.remember('USER_TO_SERVER', () => {
				return main_core.Text.toInteger(main_core.Loc.getMessage('USER_TZ_OFFSET'));
			});
		},
		get BROWSER_TO_UTC() {
			return cache.remember('BROWSER_TO_UTC', () => {
				const offset = main_core.Text.toInteger(new Date().getTimezoneOffset() * 60);
				return -offset;
			});
		}
	};
	Object.freeze(Offset);

	function normalizeTimeValue(timeValue) {
		if (main_core.Type.isDate(timeValue)) {
			return getTimestampFromDate(timeValue);
		}
		return main_core.Text.toInteger(timeValue);
	}
	function createDateFromTimestamp(timestampInSeconds) {
		return new Date(timestampInSeconds * 1000);
	}
	function getTimestampFromDate(date) {
		return Math.floor(date.getTime() / 1000);
	}

	let offset = Offset;
	function getOffset() {
		return offset;
	}
	function getNowTimestamp() {
		return getTimestampFromDate(new Date());
	}

	let BrowserTime = function () {
		function BrowserTime() {
			babelHelpers.classCallCheck(this, BrowserTime);
		}
		return babelHelpers.createClass(BrowserTime, null, [{
			key: "getDate",
			value:
			function getDate(utcTimestamp = null) {
				const timestamp = main_core.Type.isNumber(utcTimestamp) ? utcTimestamp : this.getTimestamp();
				return createDateFromTimestamp(timestamp);
			}
		}, {
			key: "toUserDate",
			value: function toUserDate(browserTime) {
				return createDateFromTimestamp(this.toUser(browserTime));
			}
		}, {
			key: "toServerDate",
			value: function toServerDate(browserTime) {
				return createDateFromTimestamp(this.toServer(browserTime));
			}
		}, {
			key: "toUser",
			value: function toUser(browserTime) {
				return this.toServer(browserTime) + getOffset().USER_TO_SERVER;
			}
		}, {
			key: "toServer",
			value: function toServer(browserTime) {
				return normalizeTimeValue(browserTime) - getOffset().BROWSER_TO_UTC + getOffset().SERVER_TO_UTC;
			}
		}, {
			key: "getTimestamp",
			value: function getTimestamp() {
				return getNowTimestamp();
			}
		}]);
	}();

	let ServerTime = function () {
		function ServerTime() {
			babelHelpers.classCallCheck(this, ServerTime);
		}
		return babelHelpers.createClass(ServerTime, null, [{
			key: "getDate",
			value:
			function getDate(utcTimestamp = null) {
				if (main_core.Type.isNumber(utcTimestamp)) {
					const browserToServerOffset = getOffset().SERVER_TO_UTC - getOffset().BROWSER_TO_UTC;
					return createDateFromTimestamp(utcTimestamp + browserToServerOffset);
				}
				return BrowserTime.toServerDate(BrowserTime.getDate());
			}
		}, {
			key: "toUserDate",
			value: function toUserDate(serverTime) {
				return createDateFromTimestamp(this.toUser(serverTime));
			}
		}, {
			key: "toBrowserDate",
			value: function toBrowserDate(serverTime) {
				return createDateFromTimestamp(this.toBrowser(serverTime));
			}
		}, {
			key: "toUser",
			value: function toUser(serverTime) {
				return normalizeTimeValue(serverTime) + getOffset().USER_TO_SERVER;
			}
		}, {
			key: "toBrowser",
			value: function toBrowser(serverTime) {
				return normalizeTimeValue(serverTime) + getOffset().BROWSER_TO_UTC - getOffset().SERVER_TO_UTC;
			}
		}, {
			key: "getTimestamp",
			value: function getTimestamp() {
				return BrowserTime.toServer(BrowserTime.getTimestamp());
			}
		}]);
	}();

	function _classPrivateGetter(s, r, a) { return a(_assertClassBrand$1(s, r)); }
	function _assertClassBrand$1(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	let UserTime = function () {
		function UserTime() {
			babelHelpers.classCallCheck(this, UserTime);
		}
		return babelHelpers.createClass(UserTime, null, [{
			key: "getDate",
			value:
			function getDate(utcTimestamp = null) {
				if (main_core.Type.isNumber(utcTimestamp)) {
					return createDateFromTimestamp(utcTimestamp + _classPrivateGetter(UserTime, this, _get_userToBrowserOffset));
				}
				return createDateFromTimestamp(this.getTimestamp());
			}
		}, {
			key: "toBrowserDate",
			value:
			function toBrowserDate(userTime) {
				return createDateFromTimestamp(this.toBrowser(userTime));
			}
		}, {
			key: "toServerDate",
			value: function toServerDate(userTime) {
				return createDateFromTimestamp(this.toServer(userTime));
			}
		}, {
			key: "toUTCTimestamp",
			value: function toUTCTimestamp(userTime) {
				return normalizeTimeValue(userTime) - _classPrivateGetter(UserTime, this, _get_userToBrowserOffset);
			}
		}, {
			key: "toBrowser",
			value: function toBrowser(userTime) {
				return normalizeTimeValue(userTime) + getOffset().BROWSER_TO_UTC - getOffset().SERVER_TO_UTC - getOffset().USER_TO_SERVER;
			}
		}, {
			key: "toServer",
			value: function toServer(userTime) {
				return normalizeTimeValue(userTime) - getOffset().USER_TO_SERVER;
			}
		}, {
			key: "getTimestamp",
			value: function getTimestamp() {
				return BrowserTime.toUser(BrowserTime.getTimestamp());
			}
		}]);
	}();
	function _get_userToBrowserOffset(_this) {
		const userToUTCOffset = getOffset().SERVER_TO_UTC + getOffset().USER_TO_SERVER;
		return userToUTCOffset - getOffset().BROWSER_TO_UTC;
	}

	var _DurationFormat;
	function _classPrivateMethodInitSpec(e, a) { _checkPrivateRedeclaration(e, a), a.add(e); }
	function _checkPrivateRedeclaration(e, t) { if (t.has(e)) throw new TypeError("Cannot initialize the same private elements twice on an object"); }
	function _assertClassBrand(e, t, n) { if ("function" == typeof e ? e === t : e.has(t)) return arguments.length < 3 ? t : n; throw new TypeError("Private element is not present on this object"); }
	const defaultOptions = {
		format: 'Y m d H i s',
		style: 'long'
	};
	var _DurationFormat_brand = new WeakSet();
	let DurationFormat = function () {
		function DurationFormat(milliseconds) {
			babelHelpers.classCallCheck(this, DurationFormat);
			_classPrivateMethodInitSpec(this, _DurationFormat_brand);
			this.milliseconds = Math.abs(milliseconds);
		}
		return babelHelpers.createClass(DurationFormat, [{
			key: "seconds",
			get: function () {
				return Math.floor(this.milliseconds / DurationFormat.getUnitDurations().s);
			}
		}, {
			key: "minutes",
			get: function () {
				return Math.floor(this.milliseconds / DurationFormat.getUnitDurations().i);
			}
		}, {
			key: "hours",
			get: function () {
				return Math.floor(this.milliseconds / DurationFormat.getUnitDurations().H);
			}
		}, {
			key: "days",
			get: function () {
				return Math.floor(this.milliseconds / DurationFormat.getUnitDurations().d);
			}
		}, {
			key: "months",
			get: function () {
				return Math.floor(this.milliseconds / DurationFormat.getUnitDurations().m);
			}
		}, {
			key: "years",
			get: function () {
				return Math.floor(this.milliseconds / DurationFormat.getUnitDurations().Y);
			}
		}, {
			key: "format",
			value: function format(formatOptions = defaultOptions) {
				const options = {
					...defaultOptions,
					...formatOptions
				};
				const orderedUnits = main_core.Loc.getMessage('FD_UNIT_ORDER').split(' ');
				const separator = _assertClassBrand(_DurationFormat_brand, this, _getSeparator).call(this, options.style);
				const formatUnits = new Set(options.format.split(' '));
				const maxUnit = _assertClassBrand(_DurationFormat_brand, this, _getMaxUnit).call(this, options.format);
				return orderedUnits.filter(unit => formatUnits.has(unit)).map(unit => _assertClassBrand(_DurationFormat_brand, this, _formatUnit).call(this, unit, unit !== maxUnit, options.style)).filter(unit => unit !== '').join(separator);
			}
		}, {
			key: "formatClosest",
			value: function formatClosest(formatOptions = defaultOptions) {
				const options = {
					...defaultOptions,
					...formatOptions
				};
				const maxUnit = _assertClassBrand(_DurationFormat_brand, this, _getMaxUnit).call(this, options.format);
				return _assertClassBrand(_DurationFormat_brand, this, _formatUnit).call(this, maxUnit, false, options.style);
			}
		}], [{
			key: "createFromSeconds",
			value: function createFromSeconds(seconds) {
				return new DurationFormat(seconds * DurationFormat.getUnitDurations().s);
			}
		}, {
			key: "createFromMinutes",
			value: function createFromMinutes(minutes) {
				return new DurationFormat(minutes * DurationFormat.getUnitDurations().i);
			}
		}, {
			key: "getUnitDurations",
			value: function getUnitDurations() {
				return {
					s: 1000,
					i: 60000,
					H: 3_600_000,
					d: 86_400_000,
					m: 2_678_400_000,
					Y: 31_536_000_000
				};
			}
		}]);
	}();
	_DurationFormat = DurationFormat;
	function _getSeparator(style) {
		if (style === 'short') {
			return main_core.Loc.getMessage('FD_SEPARATOR_SHORT').replaceAll('&#32;', ' ');
		}
		return main_core.Loc.getMessage('FD_SEPARATOR').replaceAll('&#32;', ' ');
	}
	function _getMaxUnit(format) {
		const formatUnits = new Set(format.split(' '));
		const units = Object.entries(_DurationFormat.getUnitDurations()).filter(([unit]) => formatUnits.has(unit));
		return units.reduce((closestDuration, unitDuration) => {
			const whole = Math.floor(this.milliseconds / unitDuration[1]) >= 1;
			const max = unitDuration[1] > closestDuration[1];
			return whole && max ? unitDuration : closestDuration;
		}, units[0])[0];
	}
	function _formatUnit(unitStr, mod, style) {
		const value = mod ? _assertClassBrand(_DurationFormat_brand, this, _getUnitPropertyModByFormat).call(this, unitStr) : _assertClassBrand(_DurationFormat_brand, this, _getUnitPropertyByFormat).call(this, unitStr);
		if (mod && value === 0) {
			return '';
		}
		const now = Date.now() / 1000;
		const unitDuration = value * _assertClassBrand(_DurationFormat_brand, this, _getUnitDuration).call(this, unitStr) / 1000;
		const format = style === 'short' ? `${unitStr}short` : `${unitStr}diff`;
		return DateTimeFormat.format(format, now - unitDuration, now);
	}
	function _getUnitPropertyModByFormat(unitStr) {
		const propsMod = {
			s: this.seconds % 60,
			i: this.minutes % 60,
			H: this.hours % 24,
			d: this.days % 31,
			m: this.months % 12,
			Y: this.years
		};
		return propsMod[unitStr];
	}
	function _getUnitPropertyByFormat(unitStr) {
		const props = {
			s: this.seconds,
			i: this.minutes,
			H: this.hours,
			d: this.days,
			m: this.months,
			Y: this.years
		};
		return props[unitStr];
	}
	function _getUnitDuration(unitStr) {
		return _DurationFormat.getUnitDurations()[unitStr];
	}

	const Date$1 = DateTimeFormat;
	const Timezone = Object.freeze({
		BrowserTime,
		Offset,
		ServerTime,
		UserTime
	});

	exports.Date = Date$1;
	exports.DateTimeFormat = DateTimeFormat;
	exports.DurationFormat = DurationFormat;
	exports.Timezone = Timezone;

})(this.BX.Main = this.BX.Main || {}, BX);
//# sourceMappingURL=main.date.bundle.js.map
