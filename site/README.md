# The public **plato** website

The public website explains **plato** to educators, employers and learners, and takes inquiries ([#412](https://github.com/1111philo/plato/issues/412)). The homepage gives a short overview. Visitors choose which details to read.

| Page | Contents |
| --- | --- |
| [Home](index.html) | A sample exchange, uses for each audience, why **plato** exists and the link to AI Leaders |
| [How it works](how-it-works.html) | A lesson in screenshots, answers about grading and personalization, and the [lesson builder](how-it-works.html#builder) |
| [Research](research.html) | The three studies, and the reason and risk behind keeping lessons short |
| [Open source](open-source.html) | The license, AI model, Data Trace, access to learner data and public tests |
| [Talk to us](contact.html) | The inquiry and meeting-request form, and how 11:11 Philosopher's Group began |

It ties into the app with links only (Henry, 2026-12-21). "Sign in" opens plato.courses. "Apply to AI Leaders" opens [the form on ai-leaders.org](https://ai-leaders.org/#apply), because plato.courses/waitlist doesn't explain the program (Henry, 2026-12-22). Both forms add people to the same wait list. The app's wait-list form can be added later without redoing the page, because the app already accepts entries from other sites ([`docs/WAITLIST_API.md`](../docs/WAITLIST_API.md)).

There is no build step. To see it, serve this folder and open the address it prints:

```bash
python3 -m http.server 8080 --directory site
```

Internal links and assets use relative addresses. Serve the whole folder at a domain root or under a path such as `/about/`. Each page opens directly without routing rules. The app doesn't build or serve these files.

## Before launch

The site is ready for review. These decisions still need a person before launch.

- [ ] **Domain and host.** Any static host works. In each HTML file, make `og:image` a full address and add `og:url` and `<link rel="canonical">` for that page. Leave `?role=` out of the contact page's metadata.
- [ ] **Where inquiries go.** See "Connect the form". Confirm who replies and how soon, then say so on the contact page. `1111@philosophers.group` is a placeholder until someone confirms it.
- [ ] **Educators and employers.** Confirm what the team offers each group, who hosts the classroom and what it costs.
- [ ] **AI Leaders count.** Review the homepage sentence with Blake. Ask how many of the 1,813 learners in [his November post](https://philosophers.group/leading-with-purpose-lets-turn-social-action-into-living-wage-careers/) joined **plato**. The [cohort report](https://ai-leaders.org/report) distinguishes applicants, people who joined **plato** and Slack, and active learners.
- [ ] **Quotes.** Every page quotes Blake Bertuccelli-Booth from [philosophers.group](https://philosophers.group), at Henry's request (2026-12-22). Ask Blake to approve the choices and how each one is introduced.
- [ ] **Lesson time.** Recheck the estimate around December 28, 2026. Use the method below and update `client/tests/site.test.js` with the date and median when revising the estimate. The app still gives its 20-minute design target in the [invitation email](../server/src/lib/notifications.js), the [Getting Started lesson](../client/prompts/lessons/getting-started.md) and the [main README](../README.md). Decide whether those should change, because someone who reads the site and then accepts an invitation sees both numbers.
- [ ] **Copy and claims.** The sources are listed below. The team hasn't approved the wording, the choice of studies, or the yellow, which is new to the brand.
- [ ] **Privacy policy.** Replace both dashed placeholders (`class="todo"`) in `contact.html`, beside the send button and in the footer. Add the same footer link on the other pages. The policy has to cover what the form asks for, who reads it and how long it's kept. It also has to say that an unsent message stays in the visitor's browser tab until they send it or close the tab.
- [ ] **Learners' data.** "What happens to learners' data" in `open-source.html` doesn't link to plato.courses/privacy, because that page still says there is no tracking. Add the link once its correction is live.
- [ ] **Demo video.** If one becomes available, "One lesson, start to finish" in `how-it-works.html` is the place for it.
- [ ] **The link back from ai-leaders.org.** When arranging it, ask the site owner to correct the MIT reference to [AGPL-3.0](../LICENSE) for **plato**.

## Connect the form

The form lives in `contact.html`. With JavaScript, a `mailto:` action tells people that nothing was sent and gives them their message to email or copy. Without JavaScript, the browser can open a draft in their email app.

1. Set both the visible address and the `mailto:` link on `#contact-email` to the confirmed public email. The script uses that link if delivery fails.
2. Replace the form's `action` with an `https:` address that accepts a form post from another site, allows the site to read the response and answers with a success status. Delete `enctype`. If the service needs an extra field such as a public form key, add it as a hidden input. Everything in this folder is public. Never put a secret here, including a wait-list API key (`wlk_…`). If the service answers with an error, the page says the message didn't send. If it gives no answer within 15 seconds, or the site can't read the answer, the page says it couldn't confirm that the message was sent.
3. Test delivery and the email fallback. Check both `contact.html?role=educator` and `contact.html?role=employer`. The script selects the corresponding role, and the visitor can change it. General inquiries start with no role selected.
4. Request a meeting, enter times, follow a link and go Back. When the browser restores the meeting request, check that the times are visible. After a failed send, edit the message and clear the meeting request. Both the copy and the email draft should reflect the edits and omit meeting details.

It sends `message`, `role`, `name`, `email`, `organization`, and `meeting`, `times` and `time_zone` when someone asks for a meeting.

## Changing the site

- Keep the same navigation in every HTML file, moving `aria-current="page"` to the current page's link. The logo links home.
- `motion.js` enables touch feedback on all pages, holds each highlight until its whole line is on the screen and animates the expandable answers. Their chevrons follow the `open` attribute in `styles.css`. The navigation, answers and highlights work without JavaScript.
- `site.js` runs the contact form. It keeps an unsent message in the tab's `sessionStorage`, so a reload doesn't erase it, and stores nothing else. The native inputs control their own checkmarks and radio dots. The send button only shows success after the inbox accepts the message. The copy button only shows a check after the clipboard accepts the text.
- Each objective check draws as its sentence is highlighted. When several lines arrive together, `motion.js` sets `--wait` on each so they take turns. Without JavaScript, the row’s `--i` value sets the order. If you change a check’s SVG path, set its `--check-length` to `Math.ceil(path.getTotalLength())` in `styles.css`.
- Keep motion inside the `prefers-reduced-motion: no-preference` blocks in `styles.css` and `contact.css`. Outside the sample lesson, motion is quick feedback.
- The name is always `<b class="brand">plato</b>`: bold, lowercase, and the boldest word in its sentence. Titles and alt text stay plain.
- For quotes and background that aren't about **plato** itself, start with the blog at [philosophers.group](https://philosophers.group) (Henry, 2026-12-22). Quote the published words exactly, name the author and link to the post. `client/tests/site.test.js` lists every quote.
- Serif type is the coach speaking, so quotes from people are in Geist. The yellow highlights explain the sample on this site. The app doesn't highlight the learner's words.
- The screenshots are the real app with a sample lesson. The conversations and the learner's profile were written for this site, and the captions say so. Keep that true if you replace them.
- To retake a phone screenshot, run the app with a throwaway database, open the page at a phone's width and crop to the part you need. Add its width in the app to `e2e/tests/site.spec.js`, which checks that the text is big enough to read on a phone.
- From 62rem (992 px), the whole lesson is in one screenshot, with the notes below. Narrower screens get it in three: the opening, the revision and the completed objectives, each with the notes it illustrates. The profile and lesson builder switch to their phone screenshots at the same width. The numbers on the screenshots (`.pin`) match the notes. If you replace a screenshot, set `--x` and `--y`, in percent, so its numbers sit beside the right moment.
- Keep the opening phone screen and the full lesson in one `<picture>` so the browser downloads just the version it needs. Keep the screen reader description for the full lesson in sync with the two additional phone screens.
- Keep the lesson builder open by default so the homepage link takes educators straight to the example without JavaScript.
- Before proposing this upstream, account for `trigger-deploy.yml`: pushes to `main` and `playground` trigger app deployments, even for changes only in `site/`. Exclude those changes or host the site in its own repository.

`client/tests/site.test.js` checks claims against the app's grading rules, lesson limits, AI model, license and permissions. It also checks navigation and links. The [browser tests](../e2e/README.md) serve the site under `/about/`, run axe on every page, and check small screens, line lengths, tap targets, keyboard use, motion, navigation without JavaScript and the form.

## Where the other claims come from

| On the site | Source |
| --- | --- |
| About half an hour per lesson | On December 22, 2026, the [public health report](https://plato.courses/v1/health/agents) showed a median of 17 learner messages per completed public lesson in both the 7-day and 30-day windows (`lessons.medianExchanges`). At [1.8 minutes per message](../client/src/lib/constants.js), that gives an estimated 30.6 minutes. The 11-message design target is separate. |
| The quote check can't establish authorship | [The reviewer](../client/prompts/assessor.md) evaluates the evidence. [The code](../client/src/lib/assessment.js) matches quotes against the conversation and checks for wording copied from the coach. |
| The profile changes how the coach teaches, not what a learner has to show | "Use the learner profile for how you teach, not what you teach" in `client/prompts/coach.md` |
| Learners can read their profile, and it follows the notes they add | "Learner Profile" in `client/src/pages/Settings.jsx` |
| The coach knows what a learner showed in the unit's other lessons | "Course progress" in `docs/ARCHITECTURE.md` |
| Institutions can connect Microsoft sign-in | `docs/SSO.md` |
| No outside analytics or advertising; **plato**'s own records of sign-ins, lesson activity and opened notifications | The services listed in `client/src/lib/transparency.js`, and the server's audit log, activity fields and `notify:state` |
| Amazon doesn't use prompts or replies to train models | [Amazon Bedrock FAQs](https://aws.amazon.com/bedrock/faqs/), under Security |
| The AI Leaders application asks for details including phone number, employment status and learning goals | [The form on ai-leaders.org](https://ai-leaders.org/#apply), which gets these questions from plato.courses' [public field definitions](https://plato.courses/v1/user-fields) |
| AI Leaders is a free micro-credential run by the University of Illinois Chicago Open Source Fund | The report on ai-leaders.org |
| No truly open model on Amazon Bedrock meets **plato**'s bar yet | `SERVICES.model` in `client/src/lib/transparency.js` |
| The coach guides and leaves the answer to the learner | "Scaffold, don't solve" in `client/prompts/coach.md` |
| The coach's grading stands when the check can't run twice in a row | `checkGrading` in `client/src/lib/lessonEngine.js` |
| Sadler 1989, Chi and others 1994, VanLehn 2011 | The papers linked on the page, including [Sadler's abstract](https://link.springer.com/article/10.1007/BF00117714). They support the approach. None tested **plato** |
| Short lessons are the team's own choice, cognitive load, and the risk of fragments | [**plato**'s Microlearning](https://philosophers.group/platos-microlearning/) |
| The coach can connect lessons in the same unit | "Course progress" in `docs/ARCHITECTURE.md` |
| The question behind **plato**, and why it came from building AI Leaders | [**plato** – Better Education for Everyone](https://philosophers.group/plato-agentic-classroom/), April 2026 |
| Where AI Leaders' learners live | [Leading with Purpose](https://philosophers.group/leading-with-purpose-lets-turn-social-action-into-living-wage-careers/), November 2026 |
| Why **plato** checks for copied wording | [PSA: **plato** Is Bold and Lowercase](https://philosophers.group/psa-__plato__-is-bold-and-lowercase-test-economy-tier-models-and-apps-using-them/), November 2026 |
| The two questions about trust, what a closed model hides, and "The day one passes, we'll use it" | [The Open Source Frontier Gap Is an AI Safety Gap](https://philosophers.group/the-open-source-frontier-gap-is-an-ai-safety-gap/), December 2026 |
| 11:11 Philosopher's Group is writing tests for fair grading and giving them away | [Testing What Lasts](https://philosophers.group/testing-what-lasts-ai-safety/), December 2026 |
| 11:11 Philosopher's Group is a nonprofit that began in New Orleans in 2021 as a Sunday meetup at 11:11 AM | [The blog's homepage](https://philosophers.group/) and the [origin story](https://philosophers.notion.site/origin) it links to |
