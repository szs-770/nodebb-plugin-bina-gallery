<div class="acp-page-container">
	<!-- IMPORT admin/partials/settings/header.tpl -->

	<div class="row m-0">
		<div id="spy-container" class="col-12 col-md-8 px-0 mb-4" tabindex="0" dir="rtl">
			<form role="form" class="bina-gallery-settings">
				<div class="mb-4">
					<h5 class="fw-bold tracking-tight settings-header">הגלריה</h5>
					<div class="mb-3">
						<label class="form-label" for="cid">קטגוריית הגלריה</label>
						<select class="form-select" id="cid" name="cid" style="max-width: 24rem;">
							<option value="">– בחרו קטגוריה –</option>
							{{{ each categories }}}
							<option value="{./cid}">{./name}</option>
							{{{ end }}}
						</select>
						<p class="form-text">כל נושא בקטגוריה הזו הוא יצירה אחת, והתמונה הראשונה בו מוצגת בגלריה. נושאים נעוצים ונושאים בלי תמונה לא מוצגים. הדף: <a href="{config.relative_path}/gallery" target="_blank">/gallery</a></p>
					</div>
				</div>

				<div class="mb-4">
					<h5 class="fw-bold tracking-tight settings-header">אישור יצירות</h5>
					<div class="form-check form-switch mb-3">
						<input type="checkbox" class="form-check-input" id="moderation" name="moderation" checked>
						<label for="moderation" class="form-check-label">יצירות חדשות ממתינות לאישור מנהל לפני שהן מתפרסמות</label>
						<p class="form-text">יצירות ממתינות מופיעות ב<a href="{config.relative_path}/post-queue" target="_blank">תור האישור</a>. תגובות על יצירות לא עוברות אישור. מנהלים, מפקחים וחברי הקבוצה שלמטה מפרסמים ישירות.</p>
					</div>
					<div class="mb-3">
						<label class="form-label" for="approvedGroup">קבוצת היוצרים המאושרים</label>
						<input type="text" class="form-control" id="approvedGroup" name="approvedGroup" placeholder="יוצרים מאושרים" style="max-width: 24rem;">
						<p class="form-text">
							{{{ if groupExists }}}
							<i class="fa fa-check-circle text-success"></i> הקבוצה קיימת. <a href="{config.relative_path}/groups/{groupSlug}" target="_blank">להוספת משתמשים לקבוצה</a>
							{{{ else }}}
							<i class="fa fa-exclamation-circle text-warning"></i> אין קבוצה בשם הזה. צרו אותה בניהול ← קבוצות.
							{{{ end }}}
						</p>
					</div>
				</div>
				<div class="mb-4">
					<h5 class="fw-bold tracking-tight settings-header">אתגר יצירה שבועי</h5>
					<p class="form-text">כשאתגר מוגדר כפעיל, מוצג בראש הגלריה באנר לאתגר, נפתחת לשונית "אתגר השבוע", ובחלון שיתוף היצירה נוספת תיבת סימון להגשה לאתגר. בסיום האתגר אפשר להכריז אוטומטית על היצירה עם הכי הרבה לייקים כזוכה.</p>
					<div class="card p-3 mb-3">
						{{{ if hasChallenge }}}
						<div class="mb-2 small text-secondary">
							מצב נוכחי: <strong>{{{ if challenge.isActive }}}פעיל{{{ else }}}{{{ if challenge.isEnded }}}הסתיים{{{ else }}}מוסתר{{{ end }}}{{{ end }}}</strong> · {challenge.entryCount} יצירות הוגשו
						</div>
						{{{ end }}}
						<div class="mb-3">
							<label class="form-label" for="bg-ch-title">נושא האתגר</label>
							<input type="text" class="form-control" id="bg-ch-title" maxlength="120" value="{{{ if hasChallenge }}}{challenge.titleHtml}{{{ end }}}" placeholder="למשל: ירושלים בשלג בסגנון ציור שמן">
						</div>
						<div class="mb-3">
							<label class="form-label" for="bg-ch-desc">תיאור והנחיות (לא חובה)</label>
							<textarea class="form-control" id="bg-ch-desc" rows="2" maxlength="600" placeholder="הנחיות קצרות למשתתפים...">{{{ if hasChallenge }}}{challenge.descriptionHtml}{{{ end }}}</textarea>
						</div>
						<div class="row g-2 mb-3">
							<div class="col-sm-6">
								<label class="form-label" for="bg-ch-ends">תאריך סיום (לא חובה)</label>
								<input type="date" class="form-control" id="bg-ch-ends" value="{{{ if hasChallenge }}}{challenge.endsAtInput}{{{ end }}}">
							</div>
							<div class="col-sm-6">
								<label class="form-label" for="bg-ch-status">מצב הצגה</label>
								<select class="form-select" id="bg-ch-status">
									<option value="active" {{{ if hasChallenge }}}{{{ if challenge.isActive }}}selected{{{ end }}}{{{ end }}}>פעיל (פתוח להגשות)</option>
									<option value="ended" {{{ if hasChallenge }}}{{{ if challenge.isEnded }}}selected{{{ end }}}{{{ end }}}>הסתיים (מוצג עם הזוכה)</option>
									<option value="off" {{{ if !hasChallenge }}}selected{{{ else }}}{{{ if !challenge.isVisible }}}selected{{{ end }}}{{{ end }}}>מוסתר (ללא באנר)</option>
								</select>
							</div>
						</div>
						<div class="d-flex flex-wrap gap-2">
							<button type="button" class="btn btn-primary btn-sm" id="bg-ch-save">שמירת האתגר</button>
							<button type="button" class="btn btn-outline-primary btn-sm" id="bg-ch-new">פתיחת אתגר חדש (שומר קודם בארכיון)</button>
							{{{ if hasChallenge }}}
							{{{ if challenge.isActive }}}
							<button type="button" class="btn btn-outline-success btn-sm" id="bg-ch-end">סיום האתגר והכרזת זוכה</button>
							{{{ end }}}
							{{{ end }}}
						</div>
					</div>
					{{{ if hasChallengeHistory }}}
					<div class="small text-secondary">
						<strong>אתגרים קודמים:</strong>
						<ul class="mt-1 mb-0">
							{{{ each challengeHistory }}}
							<li>{./title} ({./entryCount} יצירות){{{ if ./winnerTid }}} — <a href="{config.relative_path}/gallery/{./winnerTid}" target="_blank">ליצירה הזוכה</a>{{{ end }}}</li>
							{{{ end }}}
						</ul>
					</div>
					{{{ end }}}
				</div>

				<div class="mb-4">
					<h5 class="fw-bold tracking-tight settings-header">ניקוד יוצרים</h5>
					<p class="form-text">לייקים על יצירות (הפוסט הראשון בנושא בקטגוריית הגלריה) לא נספרים במוניטין הרגיל של הפורום, אלא בניקוד יוצר נפרד שמוצג ב<a href="{config.relative_path}/gallery?sort=creators" target="_blank">טבלת היוצרים המובילים</a> ובפרופיל. לייקים על תגובות ממשיכים להיספר במוניטין כרגיל.</p>
					<button type="button" class="btn btn-sm btn-outline-primary" id="bina-gallery-rebuild">חישוב מחדש של ניקוד היוצרים</button>
					<p class="form-text">מחשב מחדש את הניקוד וספירת היצירות מכל היצירות שבקטגוריה. לא משנה את המוניטין.</p>
				</div>
			</form>
		</div>

		<!-- IMPORT admin/partials/settings/toc.tpl -->
	</div>
</div>
