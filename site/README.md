# The public **plato** website

One page that explains **plato** to educators, employers and learners, and takes inquiries. It answers [#412](https://github.com/1111philo/plato/issues/412). It is separate from the app: nothing here is part of the app's build or deploy.

It ties into the app with links only, to sign in or join the wait list on plato.courses (Henry, 2026-12-21). The app's wait-list form can be added later without redoing the page, because the app already accepts entries from other sites ([`docs/WAITLIST_API.md`](../docs/WAITLIST_API.md)).

There is no build step. To see it, serve this folder and open the address it prints:

```bash
python3 -m http.server 8080 --directory site
```

Every address in it is relative, so the folder works on any host, on its own domain or under a path such as `/about/`.

## Before launch

These need a person. The page is ready for review, not for the public, until they're done.

- [ ] **Domain and host.** Any static host works. Then, in `index.html`, make `og:image` a full address, and add `og:url` and `<link rel="canonical">`, so shared links show a preview.
- [ ] **Where inquiries go.** See "Connect the form". Then say on the page who reads the message. `1111@philosophers.group` is a placeholder until someone confirms it.
- [ ] **Copy and claims.** The sources are listed below. The team hasn't approved the wording, the choice of studies, or the yellow, which is new to the brand.
- [ ] **Privacy policy.** Two dashed placeholders (`class="todo"`), beside the form's button and in the footer, wait for its address. The policy has to cover this form: what it asks for, who reads it, and how long it's kept. A terms page would go in the footer too.
- [ ] **Learners' data.** "What happens to learners' data" doesn't link to plato.courses/privacy, because that page still says there is no tracking. Add the link once its correction is live.
- [ ] **Demo video.** None exists yet. "One lesson, start to finish" is the place for it.
- [ ] **The link back from ai-leaders.org.**

## Connect the form

The `action` of the form in `index.html` is the only setting. While it is a `mailto:` address, the page tells people that nothing was sent and gives them their message to email or copy.

To connect it, replace `action` with an `https:` address that accepts a form post from another site and answers with a success status, and delete `enctype`. If the service needs an extra field, such as a public form key, add it as a hidden input. Anything in this folder is public, so never put a secret here, including a wait-list API key (`wlk_…`).

It sends `message`, `role`, `name`, `email`, `organization`, and `meeting`, `times` and `time_zone` when someone asks for a meeting.

## Changing the page

- The name is always `<b class="brand">plato</b>`: bold, lowercase, and the boldest word in its sentence. Titles and alt text stay plain.
- Serif type is the coach speaking. Yellow marks a learner's words that counted.
- The screenshots are the real app with a sample lesson. The conversations and the learner's profile in them were written for this page, and the captions say so. Keep that true if you replace them.

`client/tests/site.test.js` checks the page against the code: the examples are judged by the app's own grading check, and the lesson length, number of objectives, AI model, license, links, and who can read a learner's conversations must match. `e2e/tests/site.spec.js` checks accessibility, small screens, the keyboard and the form.

## Where the other claims come from

| On the page | Source |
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
