# FR-11 Likes and comments (P1)

> Priority: P1 · Milestone: M4 · Depends on: FR-8 · Main directory: site

**Requirements**

- Embed Giscus in the single photo detail view. Comments and likes (reactions) live in GitHub Discussions; the comment area is shown on the single photo page.
- Each photo has its own discussion, keyed by the photo's md5 id (Giscus specific mapping). A discussion is created only when someone first comments or reacts.
- Visitors browse without signing in; likes and comments need a GitHub sign-in.
- The comment area UI is in Traditional Chinese and follows the site's light and dark themes.
- The comment component loads lazily, only after entering the single photo view, so it does not affect thumbnail wall performance.
- Hidden photos and the not-found page do not load the comment component.
- The owner manages content with GitHub's own features: delete comments, lock discussions, block users, and receive new comments through GitHub notifications.

**Prerequisites and limits**

- Discussions live in the same public repo as the site; that repo needs Discussions enabled and the Giscus GitHub App installed.
- Visitors without a GitHub account can only read, not interact.
- Comment and like data lives on GitHub and must be on the backup list (export regularly through the GitHub API).
- The thumbnail wall cannot show like and comment counts per photo in bulk; this is left for a later version.

**Acceptance criteria**

- AC-11.1: Opening a photo loads Giscus in the comment area; after signing in with GitHub, one can comment and react.
- AC-11.2: The same photo opened from the wall and from a direct link shows the same discussion; discussions of different photos never mix.
- AC-11.3: Photos nobody has interacted with get no discussion on GitHub in advance; the matching discussion appears only after the first comment or reaction.
- AC-11.4: Visitors who are not signed in can read existing comments and are directed to sign in when they try to comment or react.
- AC-11.5: Hidden photos and the not-found page do not load the Giscus script.
- AC-11.6: Switching between light and dark themes changes the comment area theme too, and its UI language is Traditional Chinese.
- AC-11.7: The Giscus script is not loaded before entering the single photo view, and the thumbnail wall's load time is unaffected.
- AC-11.8: After deleting a comment or locking a discussion on GitHub and reloading the photo page, the deleted comment is gone and the locked discussion is read-only, with no new comments possible.
