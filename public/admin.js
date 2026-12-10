'use strict';

import { save, load } from 'settings';
import { success, error } from 'alerts';
import { post } from 'api';

export function init() {
	load('bina-gallery', $('.bina-gallery-settings'));

	$('#save').on('click', () => {
		save('bina-gallery', $('.bina-gallery-settings'), () => {
			success('ההגדרות נשמרו.');
		});
	});

	$('#bina-gallery-rebuild').on('click', async () => {
		try {
			const res = await post('/plugins/bina-gallery/rebuild', {});
			success(`הניקוד חושב מחדש (${res.creators} יוצרים), ופרטי היצירות נקראו מחדש (${res.creations} יצירות).`);
		} catch (e) {
			error(e.message || e);
		}
	});

	async function saveChallenge(newChallenge) {
		const payload = {
			title: String($('#bg-ch-title').val() || '').trim(),
			description: String($('#bg-ch-desc').val() || '').trim(),
			endsAt: String($('#bg-ch-ends').val() || '').trim(),
			status: String($('#bg-ch-status').val() || 'active'),
			newChallenge: !!newChallenge,
		};
		try {
			await post('/plugins/bina-gallery/challenge', payload);
			success(newChallenge ? 'אתגר שבועי חדש נפתח.' : 'הגדרות האתגר נשמרו.');
			ajaxify.refresh();
		} catch (e) {
			error(e.message || e);
		}
	}

	$('#bg-ch-save').on('click', () => saveChallenge(false));
	$('#bg-ch-new').on('click', () => saveChallenge(true));
	$('#bg-ch-end').on('click', async () => {
		try {
			const res = await post('/plugins/bina-gallery/challenge/end', {});
			success(res && res.winnerTid ? 'האתגר הסתיים והוכרזה היצירה הזוכה!' : 'האתגר הסתיים.');
			ajaxify.refresh();
		} catch (e) {
			error(e.message || e);
		}
	});
}
