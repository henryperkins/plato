import { Brand, BrandText } from '../components/Brand.jsx';
import { useNavigate } from 'react-router-dom';
import usePublicBranding from '../hooks/usePublicBranding.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { Button } from '@/components/ui/button';
import { ACCESS, MEASUREMENT, SERVICES } from '../lib/transparency.js';
import {
  Card, CardHeader, CardTitle, CardContent,
} from '@/components/ui/card';

export default function Privacy() {
  const navigate = useNavigate();
  const { loggedIn } = useAuth();
  const branding = usePublicBranding('Privacy & Data Handling');

  if (!branding) return null;

  const { primary: headerBg, logo, classroomName } = branding;

  return (
    <main className="min-h-dvh shrink-0 flex flex-col items-center justify-center p-4" style={{ backgroundColor: headerBg }}>
      {logo ? (
        <img src={logo} alt={classroomName} className="h-16 w-16 mb-6 rounded-lg object-contain" />
      ) : (
        <h1 className="text-2xl font-bold text-white mb-6">{classroomName}</h1>
      )}
      <Card className="w-full max-w-3xl">
        <CardHeader>
          <CardTitle className="text-2xl">Privacy & Data Handling</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 text-sm">
          <section>
            <h2 className="text-lg font-semibold mb-2">How Your Data is Stored</h2>
            <p className="text-muted-foreground mb-2">
              <Brand /> stores your data securely in Amazon DynamoDB. Your account requires login, and all your
              lesson data is stored server-side.
            </p>
            <ul className="list-disc pl-6 space-y-1 text-muted-foreground">
              <li>
                <strong>Account information:</strong> Your name, email, username, hashed password, role, and group,
                and anything else your classroom asks for, such as a phone number.
              </li>
              <li>
                <strong>Lesson conversations:</strong> Chat messages exchanged with the AI coach are stored in
                an append-only conversation record for each lesson. This allows you to pause and resume lessons
                without losing context.
              </li>
              <li>
                <strong>Lesson progress:</strong> Your progress in each lesson, and short notes on what you showed
                you can do, are kept separately from the conversation.
              </li>
              <li>
                <strong>Learner profile:</strong> As you learn, AI writes a short profile of you: your goals,
                experience, strengths, what you find hard, how you like to learn, and any support needs you mention.
                The coach uses it to adapt to you. You can read it, and add or remove your own notes, under Learner
                Profile in Settings.
              </li>
              <li>
                <strong>Uploaded images:</strong> When you paste a screenshot into a lesson, it is compressed
                and stored as a separate record referenced by the conversation. Images are not embedded directly
                in messages to stay within database size limits.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">What <Brand /> Records About Your Activity</h2>
            <p className="text-muted-foreground mb-2"><BrandText>{MEASUREMENT}</BrandText> They cover:</p>
            <ul className="list-disc pl-6 space-y-1 text-muted-foreground">
              <li>When you sign in, and when you were last active.</li>
              <li>The lessons you start and finish, and how far you got.</li>
              <li>When you open your notifications. Opening them marks every message there as read.</li>
              <li>Which classroom messages, reminders, and weekly summaries were emailed to you.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">How Your Classroom Contacts You</h2>
            <p className="text-muted-foreground mb-2">
              Administrators can send a message to everyone, to a group, or to people they choose. It arrives
              in <Brand />, by email, or both. Your classroom can also turn on emailed reminders about a lesson you
              started and a weekly summary of your progress.
            </p>
            <p className="text-muted-foreground">
              You can turn off all three kinds of email under Email in Settings, or with the link in each one. You
              can’t turn off messages in <Brand />, or emails about your account, such as invitations and password
              resets. <Brand /> doesn’t send text messages, even if your classroom asks for your phone number.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">Signing In With Your Institution</h2>
            <p className="text-muted-foreground">
              If you sign in with your institution’s account, <Brand /> receives your name, email, and an account
              ID from it. <Brand /> keeps the ID and email to recognize you next time, and stores none of its tokens.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">Services <Brand /> Uses, and What Each Is Sent</h2>
            <p className="text-muted-foreground mb-2">
              These are the outside services <Brand /> uses. The ones marked &ldquo;only when&rdquo; depend on what
              your classroom has turned on.
            </p>
            <dl className="space-y-2 text-muted-foreground">
              {Object.entries(SERVICES).map(([id, svc]) => (
                <div key={id}>
                  <dt className="font-medium text-foreground">{svc.name}{svc.when !== 'always' ? ` (only ${svc.when})` : ''}</dt>
                  <dd><BrandText>{[svc.role, svc.sent, svc.note].filter(Boolean).join(' ')}</BrandText></dd>
                </div>
              ))}
            </dl>
            <p className="text-muted-foreground mt-2">
              Amazon states that Bedrock does not use your prompts or responses to train AI models. Review Amazon’s <a
                href="https://aws.amazon.com/bedrock/security-privacy-responsible-ai/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >Bedrock security and privacy page</a> for details.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">Trace</h2>
            <p className="text-muted-foreground">
              If you start a trace in a lesson (the Data Trace tab beside its Overview), <Brand /> records what it does
              behind that lesson until you stop it: the instructions given to the AI model, what was sent and what came back, and
              what <Brand />’s code did with it. The record is saved with the rest of your lesson data, and you can read
              and download it from the same Data Trace tab. It includes the first part of any web page you attach.
              Resetting a lesson deletes its trace.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">What Happens When You Upload Images</h2>
            <p className="text-muted-foreground mb-2">
              When you paste or upload an image during a lesson:
            </p>
            <ul className="list-disc pl-6 space-y-1 text-muted-foreground">
              <li>The image is compressed automatically to reduce storage size.</li>
              <li>It is stored in a separate database record and referenced by your conversation.</li>
              <li>The image is sent to Amazon Bedrock along with your message so the AI coach can see and
                discuss what you’ve shared.</li>
              <li>Images remain accessible when you resume a lesson later.</li>
            </ul>
            <p className="text-muted-foreground mt-2">
              <strong>Be mindful of what you share.</strong> Do not upload images containing sensitive personal
              information (passwords, credit card numbers, private documents) unless you intend for them to be
              part of your learning materials.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">Data Retention</h2>
            <p className="text-muted-foreground mb-2">
              <Brand /> keeps your account, lessons, conversations, and activity until your account is deleted. Nothing
              in them expires on its own. To have your account deleted, contact your <Brand /> administrator.
            </p>
            <p className="text-muted-foreground">
              Deleting your account also deletes your lessons, conversations, images, and learner profile. It doesn’t
              delete the invitation you signed up with, which holds your email and any details you gave with it, or
              the audit log, which holds your name, email, and sign-ins. If your classroom keeps backups, deleted
              data stays in them until they expire.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">Who Can See Your Data</h2>
            <p className="text-muted-foreground mb-2">
              The people who run your classroom can see your account details, progress, and activity, and can
              download them as a list. What else they can do depends on their role:
            </p>
            <ul className="list-disc pl-6 space-y-1 text-muted-foreground">
              {Object.entries(ACCESS).map(([role, a]) => (
                <li key={role}>
                  <strong>{a.who}</strong> {a.changes ? 'can' : 'can’t'} change your account
                  details, {a.changes === a.conversations ? 'and' : 'but'} {a.conversations ? 'can' : 'can’t'} read
                  your conversations {a.conversations ? 'and' : 'or'} learner profile.
                </li>
              ))}
            </ul>
            <p className="text-muted-foreground mt-2">
              Conversations are read with “View as User”, which is read-only, and <Brand /> logs each use.
              Administrators can also keep details and notes about you that you don’t see in <Brand />.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold mb-2">Open Source & Transparency</h2>
            <p className="text-muted-foreground">
              <Brand /> is an open source project. You can review how data is handled by viewing the source code
              at <a
                href="https://github.com/1111philo/plato"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >github.com/1111philo/plato</a>.
            </p>
          </section>

          <section className="pt-4 border-t">
            <p className="text-xs text-muted-foreground">
              This page provides transparency about how <Brand /> handles data. It is not a legal privacy policy,
              and it doesn’t cover information your classroom collects outside <Brand />. If you have questions or
              concerns about data handling, contact your <Brand /> administrator.
            </p>
          </section>
        </CardContent>
      </Card>
      <div className="mt-4 flex gap-4 items-center text-xs text-white/90">
        <Button variant="link" className="text-white/90 hover:text-white h-auto p-0" onClick={() => navigate(loggedIn ? '/lessons' : '/login')}>
          {loggedIn ? 'Back to Lessons' : 'Back to Sign In'}
        </Button>
        <span>·</span>
        <span>
          Powered by <a href="https://github.com/1111philo/plato" target="_blank" rel="noopener noreferrer" className="underline hover:text-white"><Brand /></a>.
        </span>
      </div>
    </main>
  );
}
