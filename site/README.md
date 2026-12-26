# The public **plato** website

The public website explains **plato** to educators, employers and learners, and takes inquiries ([#412](https://github.com/1111philo/plato/issues/412)). The homepage gives a short overview. Visitors choose which details to read.

| Page | Contents |
| --- | --- |
| [Home](index.html) | What **plato** is, a sample exchange, uses for each audience, why it exists and the link to AI Leaders |
| [How it works](how-it-works.html) | A lesson in screenshots, answers about grading and personalization, and the [lesson builder](how-it-works.html#builder) |
| [Research](research.html) | Six recent studies behind how **plato** teaches, what they leave open, and the reason and risk behind keeping lessons short |
| [Open source](open-source.html) | The license and self-hosting requirements, who can see learner records and what goes to Bedrock, and links to Data Trace documentation and public tests |
| [Talk to us](contact.html) | The inquiry and meeting-request form, and how 11:11 Philosopher's Group began |
| [Privacy](privacy.html) | A draft policy for this website and its contact form |
| [AI Leaders privacy policy](ai-leaders-privacy.html) | The team's draft policy for the program: ai-leaders.org, the **plato** classroom, Slack, surveys and the team's records (received 2026-12-22) |
| [Page not found](404.html) | What a visitor sees at an address that doesn't exist |

It ties into the app with links only (Henry, 2026-12-21). "Sign in" opens plato.courses. "Apply to AI Leaders" opens [the form on ai-leaders.org](https://ai-leaders.org/#apply), because plato.courses/waitlist doesn't explain the program (Henry, 2026-12-22). Both forms add people to the same wait list. The app's wait-list form can be added later without redoing the page, because the app already accepts entries from other sites ([`docs/WAITLIST_API.md`](../docs/WAITLIST_API.md)).

There is no build step. To see it, serve this folder and open the address it prints:

```bash
python3 -m http.server 8080 --directory site
```

Internal links and assets use relative addresses. Serve the whole folder at a domain root or under a path such as `/about/`. Each page opens directly without routing rules. The exception is `404.html`: it can appear at any address, so its links start at the domain root. The app doesn't build or serve these files.

## Before launch

The site is ready for review. These decisions still need a person before launch.

- [ ] **Domain and host.** The folder is set up for Cloudflare Workers (see "Put it online"), and any static host works. On Cloudflare's Free and Pro plans, a Worker can only use a domain whose DNS is on Cloudflare. On December 22, 2026, plato.courses, ai-leaders.org and philosophers.group all had theirs at Porkbun. Moving plato.courses means moving the live app's records and its email's too.
- [ ] **Search and sharing.** Once there's a domain, make `og:image` a full address in each HTML file except `404.html`, and add `og:url` and `<link rel="canonical">` for that page. On Cloudflare, leave `.html` out of those two (`/contact`), because `/contact.html` redirects there. Leave `?role=` out of the contact page's metadata.
- [ ] **Where inquiries go.** See "Connect the form". Confirm who replies and how soon, then say so on the contact page. `1111@philosophers.group` is a placeholder until someone confirms it. If it stays, name addy.io in `privacy.html`, because that service forwards the domain's mail (its MX records, December 22, 2026).
- [ ] **Educators and employers.** Confirm what the team offers each group, who hosts the classroom and what it costs.
- [ ] **AI Leaders count.** The homepage gives no number. [Blake's November post](https://philosophers.group/leading-with-purpose-lets-turn-social-action-into-living-wage-careers/) says 1,813 learners joined AI Leaders, not that they all used **plato**. The [cohort report](https://ai-leaders.org/report) distinguishes applicants, people who joined **plato** and Slack, and active learners. Ask Blake how many learned on **plato**, and add that number if it helps.
- [ ] **Quotes.** Every page quotes Blake Bertuccelli-Booth from [philosophers.group](https://philosophers.group), at Henry's request (2026-12-22). Ask Blake to approve the choices and how each one is introduced.
- [ ] **Lesson time.** Recheck the estimate around December 28, 2026. Use the method below and update `client/tests/site.test.js` with the date and median when revising the estimate. The app still gives its 20-minute design target in the [invitation email](../server/src/lib/notifications.js), the [Getting Started lesson](../client/prompts/lessons/getting-started.md) and the [main README](../README.md). Decide whether those should change, because someone who reads the site and then accepts an invitation sees both numbers.
- [ ] **Copy and claims.** The sources are listed below. The team hasn't approved the wording, the six studies, or the yellow, which is new to the brand. The studies replaced three from 1989, 1994 and 2011 on December 22, 2026, because the team asked for research from about the last five years.
- [ ] **This website's privacy policy.** `privacy.html` is a draft. It describes what the website does, and each dashed box (`class="todo"`) is something only the team can settle: who reads messages, how long they're kept, how to have one deleted, and the approval and date. If an outside service will receive the messages, name it under "Who gets it".
- [ ] **AI Leaders' privacy policy.** `ai-leaders-privacy.html` is a draft too, and each bold bracket is a gap for the team. It's separate because it doesn't cover this website or its form. `client/tests/site.test.js` fails if the "Not in effect" line goes while a bracket is left. Once the policy is in effect, link it beside "Apply to AI Leaders" on the homepage and in `how-it-works.html`.
- [ ] **Who runs AI Leaders.** The homepage says the University of Illinois Chicago Open Source Fund does, from the report on ai-leaders.org. The policy draft leaves the organization blank. Settle it, and make the two agree.
- [ ] **Learners' data.** Keep the disclosure at [Learner data](open-source.html#data). The footer's **Website privacy policy** covers this site and the contact form. As of December 25, 2026, [plato.courses/privacy](https://plato.courses/privacy) still says there is no tracking. Link to it for more detail once the corrected app copy is live.
- [ ] **Demo video.** If one becomes available, "One lesson, start to finish" in `how-it-works.html` is the place for it.
- [ ] **The link back from ai-leaders.org.** When arranging it, ask the site owner to correct the MIT reference to [AGPL-3.0](../LICENSE) for **plato**.

## Connect the form

The form in `contact.html` uses **Prepare email** while the inbox is unconfirmed. With JavaScript, the visitor can review the draft, open it in their email app or copy it. Without JavaScript, the browser can open a draft directly. Only the visitor's email app sends it. Opening the draft or copying it leaves the message in the website tab. The privacy links on this form open separately so visitors can return without retyping their answers.

Keep the draft wording until the recipient and delivery service are confirmed. Test the following with synthetic data and an isolated inbox before switching to **Send message**. Update the introduction, button, privacy disclosures and website tests together when enabling delivery.

1. Set both the visible address and the `mailto:` link on `#contact-email` to the confirmed public email. The script uses that link if delivery fails.
2. Replace the form's `action` with an `https:` address that accepts a form post from another site, allows the site to read the response and answers with a success status. Delete `enctype`. If the service needs an extra field such as a public form key, add it as a hidden input. Everything in this folder is public. Never put a secret here, including a wait-list API key (`wlk_…`). If the service answers with an error, the page says the message didn't send. If it gives no answer within 15 seconds, or the site can't read the answer, the page says it couldn't confirm that the message was sent.
3. In `_headers`, replace `mailto:` after `form-action` with the inbox's origin, such as `https://forms.example.com`, and add the same origin after `connect-src 'self'`. Until both are there, browsers block the form. `client/tests/site.test.js` checks this.
4. Test delivery and the email fallback. Check both `contact.html?role=educator` and `contact.html?role=employer`. The script selects the corresponding role, and the visitor can change it. General inquiries start with no role selected.
5. Send it once with JavaScript off. The browser then posts the fields as `application/x-www-form-urlencoded` instead of `multipart/form-data` and shows the inbox's own reply. Check that the inbox accepts both, and that its reply makes sense to a visitor.
6. Request a meeting and leave times blank. The draft should make no claim about availability. Enter times, follow a link and go Back. When the browser restores the meeting request, check that the times are visible. After a failed send, edit the message and clear the meeting request. Both the copy and the email draft should reflect the edits and omit meeting details.

It sends `message`, `role`, `name`, `email`, `organization`, and `meeting`, `times` and `time_zone` when someone asks for a meeting. Without JavaScript, `times` is always on the page and always sent, and `time_zone` never is. If you change what it asks for, change `privacy.html` too.

## Put it online

Nothing deploys the website automatically, and it's separate from the app: a push that only changes this folder or its tests doesn't deploy the app or tag a release of it. The folder is ready for [Cloudflare Workers static assets](https://developers.cloudflare.com/workers/static-assets/). Run these from `site/`:

```bash
npx cf@1.3.0 deploy . --dry-run                       # builds it and uploads nothing
npx cf@1.3.0 auth login                               # once
npx cf@1.3.0 auth whoami                              # check whose account it is
npx cf@1.3.0 previews deploy . --preview-name review  # a public link for reviewers
npx cf@1.3.0 deploy .                                 # the live website
```

| File | What it's for |
| --- | --- |
| `cloudflare.config.ts` | The Worker's name, clean addresses (`/contact.html` redirects to `/contact` and keeps `?role=`) and the page for a missing address. Add the domain here, as `domains`, once there is one |
| `_headers` | The security headers, which limit what the pages can load to this website. It also keeps `workers.dev` addresses out of search results |
| `.assetsignore` | The files in this folder that aren't published |

`privacy.html` says the website has no analytics and sets no cookies. Cloudflare can add both to a domain. Before launch, turn off Web Analytics, Bot Fight Mode and Email Address Obfuscation for it. The last one hides the contact address from visitors without JavaScript. Then open the live site and check that it sets no cookies, that the browser's console shows nothing blocked, and that the contact address is readable.

## Changing the site

- Keep the same navigation in every HTML file, moving `aria-current="page"` to the current page's link. The logo links home. Let the header groups wrap in document order so Tab follows the visible rows. `404.html` has the same links, starting at the domain root.
- The pages load nothing from other websites, and `_headers` enforces it. A script, font, image or request from somewhere else needs a change there and in `privacy.html`. Inline scripts are blocked too.
- `motion.js` enables touch feedback on all pages, holds each highlight until its whole line is on the screen and animates the expandable answers. Their chevrons follow the `open` attribute in `styles.css`. The navigation, answers and highlights work without JavaScript.
- `site.js` runs the contact form. It keeps an unsent message in the tab's `sessionStorage`, so a reload doesn't erase it, and stores nothing else. The native inputs control their own checkmarks and radio dots. The send button only shows success after the inbox accepts the message. The copy button only shows a check after the clipboard accepts the text.
- Each objective check draws as its sentence is highlighted. When several lines arrive together, `motion.js` sets `--wait` on each so they take turns. Without JavaScript, the row’s `--i` value sets the order. If you change a check’s SVG path, set its `--check-length` to `Math.ceil(path.getTotalLength())` in `styles.css`.
- Keep motion inside the `prefers-reduced-motion: no-preference` blocks in `styles.css` and `contact.css`. Outside the sample lesson, motion is quick feedback.
- The name is always `<b class="brand">plato</b>`: bold, lowercase, and the boldest word in its sentence. Titles and alt text stay plain.
- For quotes and background that aren't about **plato** itself, start with the blog at [philosophers.group](https://philosophers.group) (Henry, 2026-12-22). Quote the published words exactly, name the author and link to the post. `client/tests/site.test.js` lists every quote.
- Cite studies from about the last five years (team feedback, 2026-12-22). Read the whole paper first, say what it leaves open as well as what it found, and check that it hasn't been corrected or retracted. If no recent study supports a sentence, change the sentence. `client/tests/site.test.js` checks each study's link and year.
- Serif type is the coach speaking, so quotes from people are in Geist. The yellow highlights explain the sample on this site. The app doesn't highlight the learner's words.
- The screenshots are the real app with a sample lesson. The conversations and the learner's profile were written for this site, and the captions say so. Keep that true if you replace them. The sample coach follows the real coach's rules in `client/prompts/coach.md`: at most four sentences, one question, and never the answer.
- To retake a phone screenshot, run the app with a throwaway database, open the page at a phone's width and crop to the part you need. Add its width in the app to `e2e/tests/site.spec.js`, which checks that the text is big enough to read on a phone.
- From 62rem (992 px), the whole lesson is in one screenshot, with the notes below. Narrower screens get it in three: the opening, the revision and the completed objectives, each with the notes it illustrates. The profile and lesson builder switch to their phone screenshots at the same width. The numbers on the screenshots (`.pin`) match the notes. If you replace a screenshot, set `--x` and `--y`, in percent, so its numbers sit beside the right moment.
- Keep the opening phone screen and the full lesson in one `<picture>` so the browser downloads just the version it needs. Keep the optional text transcript and the screen reader descriptions in sync with the lesson screenshots.
- Keep the lesson builder open by default so the homepage link takes educators straight to the example without JavaScript.

`client/tests/site.test.js` checks claims against the app's grading rules, lesson limits, AI model, license, permissions and privacy page. It also checks navigation, links, what the privacy policies say about the form and about **plato**, and the Cloudflare settings. The [browser tests](../e2e/README.md) serve the site under `/about/` with the headers from `_headers`, run axe on every page, and check small screens, line lengths, tap targets, keyboard use, motion, navigation without JavaScript and the form.

## Where the other claims come from

| On the site | Source |
| --- | --- |
| About half an hour per lesson | On December 22, 2026, the [public health report](https://plato.courses/v1/health/agents) showed a median of 17 learner messages per completed public lesson in both the 7-day and 30-day windows (`lessons.medianExchanges`). At [1.8 minutes per message](../client/src/lib/constants.js), that gives an estimated 30.6 minutes. The 11-message design target is separate. |
| The quote check can't establish authorship | [The reviewer](../client/prompts/assessor.md) evaluates the evidence. [The code](../client/src/lib/assessment.js) matches quotes against the conversation and checks for wording copied from the coach. |
| The profile changes how the coach teaches, not what a learner has to show | "Use the learner profile for how you teach, not what you teach" in `client/prompts/coach.md` |
| Learners can read their profile, and it follows the notes they add | "Learner Profile" in `client/src/pages/Settings.jsx` |
| The coach knows what a learner showed in the unit's other lessons | "Course progress" in `docs/ARCHITECTURE.md` |
| Institutions can connect Microsoft sign-in | `docs/SSO.md` |
| Which lesson records classroom staff can review | `impersonation.use` in `server/src/lib/permissions.js` and [Admin “View as User”](../docs/ARCHITECTURE.md#admin-view-as-user) |
| What learner material is sent to Bedrock | `SERVICES.bedrock` in `client/src/lib/transparency.js` |
| No outside analytics or advertising; **plato**'s own records of sign-ins, lesson activity and opened notifications | `TRACKING` in `client/src/lib/transparency.js`, which the app's own pages show in the same words. It rests on the services listed there, and on the server's audit log, activity fields and `notify:state` |
| What the contact form asks for, and what stays in the browser | `contact.html` and `site.js` |
| What the AI Leaders policy says about **plato** | The team's draft, checked against the code on December 22, 2026: roles in `client/src/lib/permissions.js`, what the AI is sent in `client/src/lib/transparency.js`, the audit log in `server/template.yaml`, backups in `docs/DEPLOY.md`, and signup, which keeps a used invite and its answers (`markInviteUsed`). What it says about the program's other tools and records is the team's |
| No cookies or analytics on this website, and nothing loaded from other websites | The files in this folder, and the browser tests that record every request |
| Amazon doesn't use prompts or replies to train models | [Amazon Bedrock security and privacy](https://aws.amazon.com/bedrock/security-privacy-responsible-ai/) |
| The AI Leaders application asks for details including phone number, employment status and learning goals | [The form on ai-leaders.org](https://ai-leaders.org/#apply), which gets these questions from plato.courses' [public field definitions](https://plato.courses/v1/user-fields) |
| AI Leaders is a free micro-credential run by the University of Illinois Chicago Open Source Fund | The report on ai-leaders.org |
| The coach uses a proprietary model, and self-hosting requires Bedrock access for live lessons | `SERVICES.model` in `client/src/lib/transparency.js` and [the setup guide](../README.md#ai-provider) |
| The model decision, Data Trace's grading evidence and public tests | [`docs/MODEL_SELECTION.md`](../docs/MODEL_SELECTION.md), the `verdict` view in `client/src/lib/traceView.js`, [`docs/AGENT_EVALS.md`](../docs/AGENT_EVALS.md), and [`evals/results`](../evals/results/) |
| The coach guides and leaves the answer to the learner | "Scaffold, don't solve" in `client/prompts/coach.md` |
| The coach's grading stands when the check can't run twice in a row | `checkGrading` in `client/src/lib/lessonEngine.js` |
| Short lessons taught hospital staff about delirium | [Hunter and others, 2026](https://doi.org/10.1093/ageing/afag129), a review of 15 studies of lessons under 15 minutes. Of 40 results, 36 were positive and 12 were statistically significant. In the pooled studies, knowledge of delirium (effect size 0.80) and recognizing it (0.91) both improved. The comparison groups got no training |
| Short units taught store workers about dementia | [Matsumoto and others, 2022](https://doi.org/10.1093/geront/gnac182), a randomized trial that analyzed 150 workers. After a month, attitudes (0.70) and knowledge (0.59) had improved more than in the waiting group. The difference in helping customers wasn't statistically significant |
| Students do better work with a rubric | [Panadero and others, 2023](https://doi.org/10.1007/s10648-023-09823-4), a review of 21 studies. The average effect was 0.57, or 0.45 after correcting for publication bias. **plato** gives learners objectives and a description of finished work, which is close to a rubric but isn't one |
| AI that gives answers can harm learning, and hints avoid that | [Bastani and others, 2025](https://doi.org/10.1073/pnas.2422633122), a randomized trial. With the ordinary chatbot, students did 48% better in practice and 17% worse on the exam. With hints, their exam scores were no different from those of students without AI, so it doesn't show that a coach who gives hints beats studying without AI |
| Explaining something in your own words can help | [Fiorella, 2023](https://doi.org/10.1007/s10648-023-09769-7), a review. Specific prompts and feedback help, and some studies found no benefit |
| Students learned more from an AI tutor with personal feedback than from a class | [Kestin and others, 2025](https://doi.org/10.1038/s41598-025-97652-6), a randomized trial with 194 students. The median test score was 4.5 with the tutor and 3.5 in class, and 70% of the tutor group took less than the hour the class did |
| No study tested **plato** | All six used other lessons and tools. They support the approach |
| Short lessons are the team's own choice, cognitive load, and the risk of fragments | [**plato**'s Microlearning](https://philosophers.group/platos-microlearning/) |
| The coach can connect lessons in the same unit | "Course progress" in `docs/ARCHITECTURE.md` |
| The question behind **plato**, and why it came from building AI Leaders | [**plato** – Better Education for Everyone](https://philosophers.group/plato-agentic-classroom/), April 2026 |
| Where AI Leaders' learners live | [Leading with Purpose](https://philosophers.group/leading-with-purpose-lets-turn-social-action-into-living-wage-careers/), November 2026 |
| Why **plato** checks for copied wording | [PSA: **plato** Is Bold and Lowercase](https://philosophers.group/psa-__plato__-is-bold-and-lowercase-test-economy-tier-models-and-apps-using-them/), November 2026 |
| “The day one passes, we’ll use it.” | [The Open Source Frontier Gap Is an AI Safety Gap](https://philosophers.group/the-open-source-frontier-gap-is-an-ai-safety-gap/), December 2026 |
| 11:11 Philosopher's Group is a nonprofit that began in New Orleans in 2021 as a Sunday meetup at 11:11 AM | [The blog's homepage](https://philosophers.group/) and the [origin story](https://philosophers.notion.site/origin) it links to |
