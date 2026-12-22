# The public **plato** website

The public website explains **plato** to educators, employers and learners, and takes inquiries ([#412](https://github.com/1111philo/plato/issues/412)). The homepage gives a short overview. Visitors choose which details to read.

| Page | Contents |
| --- | --- |
| [Home](index.html) | A sample exchange, uses for each audience and the link to AI Leaders |
| [How it works](how-it-works.html) | A lesson in screenshots, with expandable answers about grading, personalization and building lessons |
| [Research](research.html) | The three studies and the team's reasons for keeping lessons short |
| [Open source](open-source.html) | The license, AI model, Data Trace and access to learner data |
| [Talk to us](contact.html) | The inquiry and meeting-request form |

It ties into the app with links only, to sign in or join the wait list on plato.courses (Henry, 2026-12-21). The app's wait-list form can be added later without redoing the page, because the app already accepts entries from other sites ([`docs/WAITLIST_API.md`](../docs/WAITLIST_API.md)).

There is no build step. To see it, serve this folder and open the address it prints:

```bash
python3 -m http.server 8080 --directory site
```

Internal links and assets use relative addresses. Serve the whole folder at a domain root or under a path such as `/about/`. Each page opens directly without routing rules. The app doesn't build or serve these files.

## Before launch

The site is ready for review. These decisions still need a person before launch.

- [ ] **Domain and host.** Any static host works. In each HTML file, make `og:image` a full address and add `og:url` and `<link rel="canonical">` for that page. Leave `?role=` out of the contact page's metadata.
- [ ] **Where inquiries go.** See "Connect the form". Say on the contact page who reads the message. `1111@philosophers.group` is a placeholder until someone confirms it.
- [ ] **Copy and claims.** The sources are listed below. The team hasn't approved the wording, the choice of studies, or the yellow, which is new to the brand.
- [ ] **Privacy policy.** Replace both dashed placeholders (`class="todo"`) in `contact.html`, beside the send button and in the footer. Add the same footer link on the other pages. The policy has to cover what the form asks for, who reads it and how long it's kept.
- [ ] **Learners' data.** "What happens to learners' data" in `open-source.html` doesn't link to plato.courses/privacy, because that page still says there is no tracking. Add the link once its correction is live.
- [ ] **Demo video.** If one becomes available, "One lesson, start to finish" in `how-it-works.html` is the place for it.
- [ ] **The link back from ai-leaders.org.**

## Connect the form

The form lives in `contact.html`. With JavaScript, a `mailto:` action tells people that nothing was sent and gives them their message to email or copy. Without JavaScript, the browser can open a draft in their email app.

1. Set both the visible address and the `mailto:` link on `#contact-email` to the confirmed public email. The script uses that link if delivery fails.
2. Replace the form's `action` with an `https:` address that accepts a form post from another site, allows the site to read the response and answers with a success status. Delete `enctype`. If the service needs an extra field such as a public form key, add it as a hidden input. Everything in this folder is public. Never put a secret here, including a wait-list API key (`wlk_…`).
3. Test delivery and the email fallback. Check both `contact.html?role=educator` and `contact.html?role=employer`: the script selects the corresponding role, and the visitor can change it. General inquiries start with no role selected.

It sends `message`, `role`, `name`, `email`, `organization`, and `meeting`, `times` and `time_zone` when someone asks for a meeting.

## Changing the site

- Keep the same navigation in every HTML file, moving `aria-current="page"` to the current page's link. The logo links home. Only `contact.html` loads `site.js`; the navigation and expandable answers work without it.
- The name is always `<b class="brand">plato</b>`: bold, lowercase, and the boldest word in its sentence. Titles and alt text stay plain.
- Serif type is the coach speaking. Yellow marks a learner's words that counted.
- The screenshots are the real app with a sample lesson. The conversations and the learner's profile were written for this site, and the captions say so. Keep that true if you replace them.
- Before proposing this upstream, account for `trigger-deploy.yml`: pushes to `main` and `playground` trigger app deployments, even for changes only in `site/`. Exclude those changes or host the site in its own repository.

`client/tests/site.test.js` checks claims against the app's grading rules, lesson limits, AI model, license and permissions. It also checks navigation and links. The [browser tests](../e2e/README.md) serve the site under `/about/`, run axe on every page, and check small screens, keyboard use, navigation without JavaScript and the form.

## Where the other claims come from

| On the site | Source |
| --- | --- |
| The profile changes how the coach teaches, not what a learner has to show | "Use the learner profile for how you teach, not what you teach" in `client/prompts/coach.md` |
| Learners can read their profile, and it follows the notes they add | "Learner Profile" in `client/src/pages/Settings.jsx` |
| The coach knows what a learner showed in the unit's other lessons | "Course progress" in `docs/ARCHITECTURE.md` |
| Institutions can connect Microsoft sign-in | `docs/SSO.md` |
| No outside analytics or advertising; **plato**'s own records of sign-ins, lesson activity and opened notifications | The services listed in `client/src/lib/transparency.js`, and the server's audit log, activity fields and `notify:state` |
| Amazon doesn't use prompts or replies to train models | [Amazon Bedrock FAQs](https://aws.amazon.com/bedrock/faqs/), under Security |
| The wait list is for the classroom where AI Leaders is taught | The wait-list form on ai-leaders.org, which posts to plato.courses |
| 1,813 learners joined AI Leaders in two cohorts | [Blake's post, November 20, 2026](https://philosophers.group/leading-with-purpose-lets-turn-social-action-into-living-wage-careers/) |
| AI Leaders is a free micro-credential run by the University of Illinois Chicago Open Source Fund | The report on ai-leaders.org |
| No truly open model on Amazon Bedrock meets **plato**'s bar yet | `SERVICES.model` in `client/src/lib/transparency.js` |
| The coach guides and leaves the answer to the learner | "Scaffold, don't solve" in `client/prompts/coach.md` |
| The coach's grading stands when the check can't run twice in a row | `checkGrading` in `client/src/lib/lessonEngine.js` |
| Sadler 1989, Chi and others 1994, VanLehn 2011 | The papers linked on the page. They support the approach; none tested **plato** |
| Short lessons are the team's own choice | [**plato**'s Microlearning](https://philosophers.group/platos-microlearning/) |
