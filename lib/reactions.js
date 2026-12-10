'use strict';

/*
 * Emoji reactions for gallery creations (topic 360).
 *
 * Stored separately from post upvotes so they never affect forum reputation or creator score:
 *   bina-gallery:react:<tid>:<key>  (set of uids)
 */

const nodebb = require.main;
const db = nodebb.require('./src/database');

const REACTIONS = [
	{ key: 'fire', emoji: '🔥', label: 'אש!' },
	{ key: 'wow', emoji: '🤩', label: 'וואו!' },
	{ key: 'clap', emoji: '👏', label: 'כל הכבוד' },
	{ key: 'mindblown', emoji: '🤯', label: 'מטורף' },
	{ key: 'idea', emoji: '💡', label: 'השראה' },
];

const VALID_KEYS = new Set(REACTIONS.map(r => r.key));
const setKey = (tid, key) => `bina-gallery:react:${tid}:${key}`;

function isValidKey(key) {
	return typeof key === 'string' && VALID_KEYS.has(key);
}

async function getForCreation(tid, uid) {
	const keys = REACTIONS.map(r => setKey(tid, r.key));
	const [counts, memberships] = await Promise.all([
		db.setsCount(keys),
		uid > 0 ? db.isMemberOfSets(keys, String(uid)) : REACTIONS.map(() => false),
	]);
	return REACTIONS.map((r, i) => ({
		key: r.key,
		emoji: r.emoji,
		label: r.label,
		count: parseInt(counts[i], 10) || 0,
		reacted: !!(memberships && memberships[i]),
	}));
}

async function toggle(tid, key, uid) {
	if (!isValidKey(key)) {
		throw new Error('תגובת אימוג׳י לא מוכרת.');
	}
	const k = setKey(tid, key);
	const member = String(uid);
	const already = await db.isSetMember(k, member);
	if (already) {
		await db.setRemove(k, member);
	} else {
		await db.setAdd(k, member);
	}
	return getForCreation(tid, uid);
}

async function deleteForCreation(tid) {
	await db.deleteAll(REACTIONS.map(r => setKey(tid, r.key)));
}

module.exports = {
	REACTIONS,
	isValidKey,
	getForCreation,
	toggle,
	deleteForCreation,
};
