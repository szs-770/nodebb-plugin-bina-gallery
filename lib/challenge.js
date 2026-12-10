'use strict';

/*
 * Weekly creation challenge for bina-gallery (topics 360, 548).
 *
 * Stored in NodeBB's database:
 *   bina-gallery:challenge:current    -> hash { id, title, description, endsAt, status, createdAt, winnerTid }
 *   bina-gallery:challenge:history    -> sorted set (score: createdAt, value: id)
 *   bina-gallery:challenge:<id>       -> hash snapshot of an archived challenge
 *   bina-gallery:challenge:<id>:tids  -> sorted set of submitted topic IDs (score: timestamp)
 *
 * Each submitted creation also keeps "**אתגר שבועי:** <title>" in its post body (single source of
 * truth) and topic:<tid> fields bgChallengeId + bgChallengeTitle so it survives rebuilds.
 */

const nodebb = require.main;
const db = nodebb.require('./src/database');
const topics = nodebb.require('./src/topics');
const privileges = nodebb.require('./src/privileges');
const validator = nodebb.require('validator');

const CURRENT_KEY = 'bina-gallery:challenge:current';
const HISTORY_KEY = 'bina-gallery:challenge:history';
const entrySetKey = id => `bina-gallery:challenge:${id}:tids`;
const archiveKey = id => `bina-gallery:challenge:${id}`;

const MAX_TITLE = 120;
const MAX_DESC = 600;

function makeId() {
	const d = new Date();
	const y = d.getUTCFullYear();
	const m = String(d.getUTCMonth() + 1).padStart(2, '0');
	const day = String(d.getUTCDate()).padStart(2, '0');
	const rand = Math.random().toString(36).slice(2, 6);
	return `${y}${m}${day}-${rand}`;
}

function parseEndDate(raw) {
	const str = String(raw || '').trim();
	if (!str) {
		return 0;
	}
	// Accept YYYY-MM-DD (end of that day UTC+2 / 23:59:59) or epoch ms
	if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
		const ts = Date.parse(`${str}T21:59:59.000Z`); // ~23:59 Israel time
		return Number.isFinite(ts) ? ts : 0;
	}
	const num = parseInt(str, 10);
	return Number.isFinite(num) && num > 0 ? num : 0;
}

function formatDateInput(ts) {
	if (!ts) {
		return '';
	}
	const d = new Date(ts);
	return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function formatDeadline(endsAt) {
	if (!endsAt) {
		return { expired: false, text: 'הגשה פתוחה' };
	}
	const diff = endsAt - Date.now();
	if (diff <= 0) {
		return { expired: true, text: 'ההגשה הסתיימה' };
	}
	const hours = Math.ceil(diff / 3600000);
	if (hours <= 24) {
		return { expired: false, text: hours <= 1 ? 'שעה אחרונה להגשה!' : `עוד ${hours} שעות להגשה` };
	}
	const days = Math.ceil(diff / 86400000);
	return { expired: false, text: days === 1 ? 'יום אחרון להגשה!' : `עוד ${days} ימים להגשה` };
}

async function getCurrent() {
	const obj = await db.getObject(CURRENT_KEY);
	if (!obj || !obj.id || !obj.title) {
		return null;
	}
	const endsAt = parseInt(obj.endsAt, 10) || 0;
	const deadline = formatDeadline(endsAt);
	const status = obj.status === 'ended' ? 'ended' : (obj.status === 'off' ? 'off' : 'active');
	const accepting = status === 'active' && !deadline.expired;
	const entryCount = parseInt(await db.sortedSetCard(entrySetKey(obj.id)), 10) || 0;
	return {
		id: String(obj.id),
		title: String(obj.title),
		titleHtml: validator.escape(String(obj.title)),
		description: String(obj.description || ''),
		descriptionHtml: validator.escape(String(obj.description || '')),
		endsAt,
		endsAtInput: formatDateInput(endsAt),
		deadlineText: status === 'ended' ? 'האתגר הסתיים' : deadline.text,
		expired: deadline.expired,
		status,
		isActive: status === 'active',
		isEnded: status === 'ended',
		isVisible: status === 'active' || status === 'ended',
		accepting,
		createdAt: parseInt(obj.createdAt, 10) || 0,
		winnerTid: parseInt(obj.winnerTid, 10) || 0,
		entryCount,
	};
}

async function saveCurrent({ title, description, endsAt, status, newChallenge }) {
	const cleanTitle = String(title || '').trim().slice(0, MAX_TITLE);
	const cleanDesc = String(description || '').trim().slice(0, MAX_DESC);
	const cleanEnds = parseEndDate(endsAt);
	const cleanStatus = ['active', 'ended', 'off'].includes(status) ? status : 'active';

	if (cleanStatus === 'off' && !cleanTitle) {
		await db.delete(CURRENT_KEY);
		return null;
	}
	if (!cleanTitle) {
		throw new Error('יש להזין שם לאתגר השבועי.');
	}

	const existing = await db.getObject(CURRENT_KEY);
	let id = existing && existing.id ? String(existing.id) : makeId();
	let createdAt = existing && existing.createdAt ? parseInt(existing.createdAt, 10) : Date.now();
	let winnerTid = existing && existing.winnerTid ? parseInt(existing.winnerTid, 10) : 0;

	if (newChallenge || !existing || !existing.id) {
		if (existing && existing.id) {
			await db.setObject(archiveKey(existing.id), existing);
			await db.sortedSetAdd(HISTORY_KEY, parseInt(existing.createdAt, 10) || Date.now(), existing.id);
		}
		id = makeId();
		createdAt = Date.now();
		winnerTid = 0;
	}

	const next = {
		id,
		title: cleanTitle,
		description: cleanDesc,
		endsAt: cleanEnds,
		status: cleanStatus,
		createdAt,
		winnerTid,
	};
	await db.setObject(CURRENT_KEY, next);
	return getCurrent();
}

async function endAndPickWinner(cid) {
	const current = await getCurrent();
	if (!current) {
		throw new Error('אין אתגר פעיל לסיום.');
	}
	const entries = await getEntryTopics(current.id, cid, 0);
	const winnerTid = entries.length ? parseInt(entries[0].tid, 10) : 0;
	await db.setObjectField(CURRENT_KEY, 'status', 'ended');
	await db.setObjectField(CURRENT_KEY, 'winnerTid', winnerTid);
	const snapshot = await db.getObject(CURRENT_KEY);
	await db.setObject(archiveKey(current.id), snapshot);
	await db.sortedSetAdd(HISTORY_KEY, current.createdAt || Date.now(), current.id);
	return { challenge: await getCurrent(), winnerTid };
}

async function registerEntry(tid, challengeTitle, timestamp) {
	const cleanTitle = String(challengeTitle || '').trim();
	if (!cleanTitle) {
		return null;
	}
	const current = await getCurrent();
	// Match against current challenge if active (or if titles match), otherwise store title only
	if (current && current.title.trim() === cleanTitle) {
		await db.sortedSetAdd(entrySetKey(current.id), parseInt(timestamp, 10) || Date.now(), String(tid));
		return { id: current.id, title: current.title };
	}
	// Check archived challenges in case of rebuild/edit of an older challenge creation
	const histIds = await db.getSortedSetRevRange(HISTORY_KEY, 0, 29);
	if (histIds.length) {
		const archives = await db.getObjects(histIds.map(archiveKey));
		const match = archives.find(a => a && a.title && String(a.title).trim() === cleanTitle);
		if (match) {
			await db.sortedSetAdd(entrySetKey(match.id), parseInt(timestamp, 10) || Date.now(), String(tid));
			return { id: String(match.id), title: String(match.title) };
		}
	}
	return { id: '', title: cleanTitle };
}

async function unregisterEntry(tid, challengeId) {
	if (challengeId) {
		await db.sortedSetRemove(entrySetKey(challengeId), String(tid));
	}
}

async function getEntryTopics(challengeId, cid, uid) {
	if (!challengeId || !cid) {
		return [];
	}
	const allTids = await db.getSortedSetRevRange(entrySetKey(challengeId), 0, 500);
	if (!allTids.length) {
		return [];
	}
	const tids = await privileges.topics.filterTids('topics:read', allTids, uid);
	const list = await topics.getTopicsByTids(tids, uid);
	return list
		.filter(t => t && !t.deleted && !t.pinned && parseInt(t.cid, 10) === cid && t.thumbs && t.thumbs.length)
		.sort((a, b) => ((parseInt(b.votes, 10) || 0) - (parseInt(a.votes, 10) || 0)) || (b.timestamp - a.timestamp));
}

async function getHistory(limit = 10) {
	const ids = await db.getSortedSetRevRange(HISTORY_KEY, 0, limit - 1);
	if (!ids.length) {
		return [];
	}
	const [objs, counts] = await Promise.all([
		db.getObjects(ids.map(archiveKey)),
		db.sortedSetsCard(ids.map(entrySetKey)),
	]);
	return objs.map((o, i) => (o && o.id ? {
		id: String(o.id),
		title: validator.escape(String(o.title || '')),
		status: o.status || 'ended',
		winnerTid: parseInt(o.winnerTid, 10) || 0,
		entryCount: parseInt(counts[i], 10) || 0,
	} : null)).filter(Boolean);
}

module.exports = {
	getCurrent,
	saveCurrent,
	endAndPickWinner,
	registerEntry,
	unregisterEntry,
	getEntryTopics,
	getHistory,
};
