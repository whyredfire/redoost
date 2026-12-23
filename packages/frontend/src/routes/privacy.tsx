import { createFileRoute } from "@tanstack/solid-router";

import { ContactLink, LegalPage, Section } from "@/components/legal-page";

const PrivacyPage = () => (
  <LegalPage title="Privacy Policy" updated="23 December 2026">
    <Section title="What we store">
      <p>
        When you sign in with Google or GitHub, we store your account ID there,
        email address, and name, to know which sites are yours, and the address
        of your profile picture, which your browser loads from them to show it.
        We don't receive your password or access anything else in your account.
        Signing in with both, using the same verified email address, leads to
        the same redoost account.
      </p>
      <p>
        The files of sites you publish are stored until you delete them, and are
        public at their site address, unless you set a password. We only keep a
        scrambled form of it, which can't be read back.
      </p>
      <p>
        Our servers keep standard logs, such as IP addresses and the pages
        requested, to keep the service running and to prevent abuse.
      </p>
    </Section>

    <Section title="What stays in your browser">
      <p>
        Your sign-in token, theme, and unfinished uploads are kept in your
        browser's storage. We don't use analytics or ads. The only cookie we set
        remembers that you entered a site's password, for 30 days, on that site.
      </p>
    </Section>

    <Section title="Sharing">
      <p>
        We don't sell or share your information. Google or GitHub handles
        signing in, under its own privacy policy.
      </p>
    </Section>

    <Section title="Deleting your data">
      <p>
        You can delete your sites at any time from Your sites, and your account
        with everything stored with it from Settings, in the account menu. For
        anything else, email <ContactLink />.
      </p>
    </Section>
  </LegalPage>
);

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy Policy · redoost" }] }),
  component: PrivacyPage,
});
