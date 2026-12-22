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
- AC-11.2: Giscus is configured with `data-mapping="specific"` and `data-term=<photo id>`; the same photo rendered from the wall route and from a direct link yields the same term, and two different photos yield different terms.
- AC-11.3: The site never calls the GitHub API; the only Giscus configuration is specific mapping with `data-strict="1"`, so a discussion is created only by Giscus on the first comment or reaction (real check in w5-verify).
- AC-11.4: The embed has reactions enabled (`data-reactions-enabled="1"`), the comment slot shows the sign-in hint text from the locale files, and the site adds no authentication code of its own (sign-in happens inside the Giscus iframe).
- AC-11.5: Hidden photos and the not-found page do not load the Giscus script.
- AC-11.6: The Giscus script element has `data-lang="zh-TW"`; switching the site theme sends the Giscus `setConfig` postMessage with the matching theme (`light` or `dark`) to the iframe, or reloads the embed with the new `data-theme`.
- AC-11.7: Rendering the thumbnail wall adds no `script[src*=giscus]`; the Giscus script is added only after the single photo comment slot mounts and comes near the viewport (IntersectionObserver), and never for the not-found variant.
- AC-11.8: After deleting a comment or locking a discussion on GitHub and reloading the photo page, the deleted comment is gone and the locked discussion is read-only, with no new comments possible.
