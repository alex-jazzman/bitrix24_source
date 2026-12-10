/*
 * Third-party notice
 *
 * Derived from Jitsi Meet, react/features/base/util/math.ts
 * https://github.com/jitsi/jitsi-meet
 * Jitsi project contributors (8x8, Inc.). Copyright (c) 2013 ESTOS GmbH. Copyright (c) 2013 BlueJimp SARL.
 * Licensed under the Apache License, Version 2.0:
 * https://raw.githubusercontent.com/jitsi/jitsi-meet/master/LICENSE
 *
 * Modified by Bitrix24: ported from TypeScript to JavaScript.
 *
 * Full notices: /bitrix/js/call/THIRD_PARTY_NOTICES.txt
 */
/**
 * Compute the greatest common divisor using Euclid's algorithm.
 *
 * @param {number} num1 - First number.
 * @param {number} num2 - Second number.
 * @returns {number}
 */
export function greatestCommonDivisor(num1, num2) {
	let number1 = num1;
	let number2 = num2;
	while (number1 !== number2) {
		if (number1 > number2) {
			number1 = number1 - number2;
		}
		else {
			number2 = number2 - number1;
		}
	}
	return number2;
}
/**
 * Calculate least common multiple using gcd.
 *
 * @param {number} num1 - First number.
 * @param {number} num2 - Second number.
 * @returns {number}
 */
export function leastCommonMultiple(num1, num2) {
	const number1 = num1;
	const number2 = num2;
	const gcd = greatestCommonDivisor(number1, number2);
	return (number1 * number2) / gcd;
}
