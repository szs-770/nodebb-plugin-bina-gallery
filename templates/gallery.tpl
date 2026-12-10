<div class="bina-gallery" data-sort="{sort}" data-cid="{cid}" data-query="{filterQuery}">
	<div class="bg-hero">
		<div class="bg-hero__text">
			<h1 class="bg-hero__title"><i class="fa-solid fa-images"></i> גלריית יצירות</h1>
			<p class="bg-hero__sub">יצירות AI של חברי הקהילה. הכל מאוחסן כאן בפורום, בלי קישורים לאתרים חיצוניים.</p>
		</div>
		<div class="bg-hero__actions">
			{{{ if canPost }}}
			<button type="button" class="btn btn-primary bg-share" data-cid="{cid}" data-will-queue="{willQueue}" data-last-usage="{lastUsage}" data-challenge="{activeChallengeTitle}"><i class="fa-solid fa-plus"></i> שתפו יצירה</button>
			{{{ else }}}
			{{{ if !loggedIn }}}
			<a class="btn btn-primary" href="{config.relative_path}/login"><i class="fa-solid fa-right-to-bracket"></i> התחברו כדי לשתף</a>
			{{{ end }}}
			{{{ end }}}
			<a class="btn btn-outline-secondary" href="{config.relative_path}/category/{category.slug}"><i class="fa-solid fa-list"></i> תצוגת נושאים</a>
		</div>
	</div>

	{{{ if hasChallenge }}}
	<section class="bg-challenge {{{ if challenge.isEnded }}}bg-challenge--ended{{{ end }}}">
		<div class="bg-challenge__main">
			<div class="bg-challenge__head">
				<span class="bg-challenge__badge"><i class="fa-solid fa-trophy"></i> אתגר השבוע</span>
				<span class="bg-challenge__deadline"><i class="fa-regular fa-clock"></i> {challenge.deadlineText}</span>
				<span class="bg-challenge__count"><i class="fa-regular fa-images"></i> {challenge.entryCount} יצירות</span>
			</div>
			<h2 class="bg-challenge__title">{challenge.titleHtml}</h2>
			{{{ if challenge.descriptionHtml }}}
			<p class="bg-challenge__desc">{challenge.descriptionHtml}</p>
			{{{ end }}}
			<div class="bg-challenge__actions">
				{{{ if challenge.accepting }}}
				{{{ if canPost }}}
				<button type="button" class="btn btn-primary btn-sm bg-share bg-challenge-submit" data-cid="{cid}" data-will-queue="{willQueue}" data-last-usage="{lastUsage}" data-challenge="{activeChallengeTitle}" data-for-challenge="true"><i class="fa-solid fa-trophy"></i> הגשת יצירה לאתגר</button>
				{{{ else }}}
				{{{ if !loggedIn }}}
				<a class="btn btn-primary btn-sm" href="{config.relative_path}/login"><i class="fa-solid fa-right-to-bracket"></i> התחברו כדי להשתתף</a>
				{{{ end }}}
				{{{ end }}}
				{{{ end }}}
				{{{ if !challengeView }}}
				<a class="btn btn-outline-secondary btn-sm" href="{config.relative_path}/gallery?sort=challenge"><i class="fa-solid fa-layer-group"></i> ליצירות האתגר</a>
				{{{ end }}}
			</div>
		</div>
		{{{ if hasChallengeWinner }}}
		<a class="bg-challenge__winner" href="{config.relative_path}/gallery/{challengeWinner.tid}">
			<img src="{challengeWinner.thumb}" alt="{challengeWinner.title}">
			<div class="bg-challenge__winner-info">
				<span class="bg-challenge__winner-label">🥇 הזוכה באתגר</span>
				<strong class="bg-challenge__winner-title">{challengeWinner.title}</strong>
				<span class="bg-challenge__winner-meta">{challengeWinner.user.displayname} · <i class="fa-solid fa-heart"></i> {challengeWinner.votes}</span>
			</div>
		</a>
		{{{ end }}}
	</section>
	{{{ end }}}

	{{{ if hasFeatured }}}
	<a class="bg-featured bg-open" href="{config.relative_path}/gallery/{featured.tid}" data-tid="{featured.tid}" data-pid="{featured.pid}" data-image="{featured.image}" data-large="{featured.large}" data-title="{featured.title}" data-votes="{featured.votes}" data-upvoted="{featured.upvoted}" data-replies="{featured.replies}" data-author="{featured.user.displayname}" data-userslug="{featured.user.userslug}" data-tool="{featured.tool}" data-styles="{featured.styles}" data-has-prompt="{featured.hasPrompt}" data-usage="{featured.usage}">
		<img src="{featured.thumb}" alt="{featured.title}" {{{ if featured.w }}}width="{featured.w}" height="{featured.h}" {{{ end }}}>
		<div class="bg-featured__info">
			<span class="bg-featured__badge"><i class="fa-solid fa-crown"></i> יצירת היום</span>
			<div class="bg-featured__title">{featured.title}</div>
			<div class="bg-featured__meta">
				<span>{{buildAvatar(featured.user, "20px", true)}} {featured.user.displayname}</span>
				<span><i class="fa-solid fa-heart"></i> {featured.votes}</span>
			</div>
		</div>
	</a>
	{{{ end }}}

	<ul class="bg-sorts nav nav-pills" role="tablist">
		{{{ each sorts }}}
		<li class="nav-item"><a class="nav-link {{{ if ./active }}}active{{{ end }}}" href="{config.relative_path}{./url}">{{{ if ./icon }}}<i class="fa-solid {./icon}"></i> {{{ end }}}{./label}</a></li>
		{{{ end }}}
	</ul>

	{{{ if !creatorsView }}}
	<form class="bg-filters" role="search" aria-label="סינון יצירות">
		<input type="hidden" name="sort" value="{sort}">
		<label class="bg-filter {{{ if filters.tool }}}is-set{{{ end }}}">
			<i class="fa-solid fa-wand-magic-sparkles"></i>
			<select name="tool" class="form-select form-select-sm" aria-label="כלי">
				<option value="">כל הכלים</option>
				{{{ each facets.tools }}}
				<option value="{./value}" {{{ if ./selected }}}selected{{{ end }}}>{./label} ({./count})</option>
				{{{ end }}}
			</select>
		</label>
		<label class="bg-filter {{{ if filters.style }}}is-set{{{ end }}}">
			<i class="fa-solid fa-palette"></i>
			<select name="style" class="form-select form-select-sm" aria-label="סגנון">
				<option value="">כל הסגנונות</option>
				{{{ each facets.styles }}}
				<option value="{./value}" {{{ if ./selected }}}selected{{{ end }}}>{./label} ({./count})</option>
				{{{ end }}}
			</select>
		</label>
		<label class="bg-filter {{{ if filters.usage }}}is-set{{{ end }}}">
			<i class="fa-solid fa-scale-balanced"></i>
			<select name="usage" class="form-select form-select-sm" aria-label="אישור שימוש">
				<option value="">כל השימושים</option>
				{{{ each facets.usages }}}
				<option value="{./value}" {{{ if ./selected }}}selected{{{ end }}}>{./label}</option>
				{{{ end }}}
			</select>
		</label>
		{{{ if filtered }}}
		<a class="bg-filters__clear" href="{config.relative_path}{clearUrl}"><i class="fa-solid fa-xmark"></i> ניקוי הסינון</a>
		<span class="bg-filters__count">{total} יצירות</span>
		{{{ end }}}
	</form>
	{{{ end }}}

	{{{ if creatorsView }}}
	<div class="bg-leaders">
		<p class="bg-leaders__intro">הניקוד של יוצר הוא סך הלייקים שקיבל על היצירות שלו בגלריה. זה ניקוד נפרד מהמוניטין הרגיל של הפורום.</p>
		{{{ if noLeaders }}}
		<div class="bg-empty"><i class="fa-solid fa-trophy"></i><p>עוד אין יוצרים עם לייקים. שתפו יצירה ותהיו הראשונים בטבלה!</p></div>
		{{{ end }}}
		<ol class="bg-leaders__list">
			{{{ each leaders }}}
			<li class="bg-leader {{{ if ./top3 }}}bg-leader--top{{{ end }}}">
				<span class="bg-leader__rank">{{{ if ./medal }}}{./medal}{{{ else }}}{./rank}{{{ end }}}</span>
				<a class="bg-leader__user" href="{config.relative_path}/user/{./user.userslug}/gallery">{{buildAvatar(./user, "36px", true)}} <span>{./user.displayname}</span></a>
				<span class="bg-leader__creations" title="יצירות"><i class="fa-regular fa-image"></i> {./creations}</span>
				<span class="bg-leader__score" title="ניקוד יוצר"><i class="fa-solid fa-heart"></i> {./score}</span>
			</li>
			{{{ end }}}
		</ol>
	</div>
	{{{ end }}}


	{{{ if empty }}}
	<div class="bg-empty">
		{{{ if emptyFiltered }}}
		<i class="fa-solid fa-filter-circle-xmark"></i>
		<p>אין יצירות שמתאימות לסינון. <a href="{config.relative_path}{clearUrl}">ניקוי הסינון</a></p>
		{{{ else }}}
		{{{ if emptyChallenge }}}
		<i class="fa-solid fa-trophy"></i>
		<p>עדיין לא הוגשו יצירות לאתגר השבוע. תהיו הראשונים להשתתף!</p>
		{{{ else }}}
		{{{ if emptyFollowing }}}
		<i class="fa-solid fa-user-group"></i>
		<p>כאן יופיעו יצירות של יוצרים שאתם עוקבים אחריהם. אפשר לעקוב אחרי יוצר מעמוד של יצירה שלו.</p>
		{{{ else }}}
		<i class="fa-regular fa-image"></i>
		<p>עוד אין כאן יצירות. תהיו הראשונים לשתף!</p>
		{{{ end }}}
		{{{ end }}}
		{{{ end }}}
	</div>
	{{{ end }}}

	<div class="bg-grid">
		{{{ each items }}}
		<!-- IMPORT partials/bina-gallery/card.tpl -->
		{{{ end }}}
	</div>

	{{{ if hasMore }}}
	<div class="bg-more">
		<button type="button" class="btn btn-outline-primary bg-load-more" data-next="{nextPage}">טעינת יצירות נוספות</button>
	</div>
	{{{ end }}}
</div>
