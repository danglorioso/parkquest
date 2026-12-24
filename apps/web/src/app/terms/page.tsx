import type { Metadata } from "next";
import Link from "next/link";
import { LegalLayout, LegalSection } from "@/components/public/LegalLayout";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Read the Terms of Service for ParkQuest — the rules and guidelines for using the app.",
};

export default function TermsPage() {
  return (
    <LegalLayout title="Terms of Service" effective="June 9, 2026" sections={SECTIONS}>
      <TermsContent />
    </LegalLayout>
  );
}

const SECTIONS = [
  "Eligibility",
  "Your account",
  "Acceptable use",
  "User content",
  "Privacy",
  "Intellectual property",
  "Third-party services",
  "Disclaimers",
  "Limitation of liability",
  "Indemnification",
  "Termination",
  "Changes to these terms",
  "Governing law",
  "Contact",
];

const Section = LegalSection;

function P({ children }: { children: React.ReactNode }) {
  return <p style={{ margin: 0, marginBottom: 14 }}>{children}</p>;
}

function Ul({ items }: { items: string[] }) {
  return (
    <ul style={{ margin: "0 0 14px 0", paddingLeft: 22 }}>
      {items.map((item, i) => (
        <li key={i} style={{ marginBottom: 6 }}>{item}</li>
      ))}
    </ul>
  );
}

function TermsContent() {
  return (
    <>
      {/* Lead */}
      <div
        style={{
          background: "var(--surface)",
          border: "0.5px solid var(--hairline)",
          borderRadius: 14,
          padding: "24px 28px",
          marginBottom: 48,
          fontSize: 15,
          color: "var(--ink-soft)",
          lineHeight: 1.7,
        }}
      >
        These Terms of Service (&ldquo;Terms&rdquo;) govern your access to and use of ParkQuest, including its website, web application, and any related services (collectively, the &ldquo;Service&rdquo;). By creating an account or using the Service, you agree to these Terms. If you do not agree, do not use ParkQuest.
      </div>

      <Section title="Eligibility">
        <P>You must be at least 13 years old to use ParkQuest. By using the Service you represent that you meet this requirement. If you are under 18, you represent that your parent or guardian has reviewed and agreed to these Terms on your behalf.</P>
        <P>ParkQuest is currently available only to users in the United States. Access from other jurisdictions is not supported and may not function correctly.</P>
      </Section>

      <Section title="Your account">
        <P>You are responsible for maintaining the confidentiality of your account credentials and for all activity that occurs under your account. Choose a strong password and do not share your login with others.</P>
        <P>You agree to provide accurate information when creating your account and to keep it up to date. Usernames must be appropriate and may not impersonate another person, contain offensive language, or mislead other users.</P>
        <P>We reserve the right to suspend or terminate accounts that violate these Terms, at our sole discretion and without prior notice when necessary to protect the Service or other users.</P>
      </Section>

      <Section title="Acceptable use">
        <P>You agree to use ParkQuest only for its intended purpose — tracking national park visits, journaling, planning trips, earning badges, and connecting with other explorers.</P>
        <P>You must not:</P>
        <Ul items={[
          "Post content that is unlawful, abusive, threatening, harassing, defamatory, obscene, or otherwise objectionable.",
          "Upload files or content that infringe any third party's intellectual property rights.",
          "Use the Service to send spam, unsolicited messages, or commercial solicitations to other users.",
          "Attempt to gain unauthorized access to any part of the Service or another user's account.",
          "Scrape, crawl, or otherwise extract data from the Service in bulk without written permission.",
          "Use the Service in any way that could damage, disable, overburden, or impair its infrastructure.",
          "Reverse-engineer, decompile, or attempt to extract the source code of the Service.",
          "Use automated tools, bots, or scripts to interact with the Service in ways that could harm other users or the platform.",
        ]} />
      </Section>

      <Section title="User content">
        <P><strong>Your content.</strong> You retain ownership of the content you submit to ParkQuest — journal entries, photos, posts, and other material you create (&ldquo;User Content&rdquo;).</P>
        <P><strong>License to us.</strong> By submitting User Content, you grant ParkQuest a non-exclusive, worldwide, royalty-free license to store, display, and distribute that content as necessary to operate the Service. For content you share publicly (feed posts, public profile data), this license also covers making it visible to other users.</P>
        <P><strong>Your responsibility.</strong> You are solely responsible for the User Content you submit. You represent that you have all necessary rights to share it and that it does not violate any law or third-party rights.</P>
        <P><strong>Removal.</strong> We may remove User Content that violates these Terms or that we determine, in our sole discretion, is harmful to the Service or its users.</P>
      </Section>

      <Section title="Privacy">
        <P>
          Our{" "}
          <Link href="/privacy" style={{ color: "var(--primary)", fontWeight: 600, textDecoration: "none" }}>
            Privacy Policy
          </Link>
          {" "}describes how we collect, use, and protect your information. By using ParkQuest you agree to our data practices as described there.
        </P>
      </Section>

      <Section title="Intellectual property">
        <P>ParkQuest and its original content — including the name, logo, design, code, and all features not constituting User Content — are the exclusive property of Dan Glorioso. Nothing in these Terms grants you a right to use the ParkQuest name, logo, or any other brand elements.</P>
        <P>The U.S. National Park names, logos, and imagery are the property of the National Park Service and the U.S. government. ParkQuest is an independent project and is not affiliated with, endorsed by, or sponsored by the National Park Service.</P>
      </Section>

      <Section title="Third-party services">
        <P>ParkQuest integrates third-party services including Clerk (authentication), Apple and Google (sign-in), Vercel (hosting), and Cloudflare (file storage). Your use of those services is subject to their respective terms and privacy policies. We are not responsible for the practices of any third-party service.</P>
      </Section>

      <Section title="Disclaimers">
        <P>ParkQuest is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of any kind, express or implied. We do not warrant that the Service will be uninterrupted, error-free, or free of harmful components. We do not guarantee the accuracy of any park information, weather data, or other third-party data displayed in the app.</P>
        <P>Park visit planning, trail conditions, and travel safety are entirely your responsibility. Always consult official National Park Service resources and follow posted regulations before visiting a park.</P>
      </Section>

      <Section title="Limitation of liability">
        <P>To the fullest extent permitted by applicable law, ParkQuest and its creator shall not be liable for any indirect, incidental, special, consequential, or punitive damages arising from your use of or inability to use the Service — including loss of data, loss of profits, or any other intangible losses — even if we have been advised of the possibility of such damages.</P>
        <P>Our total liability to you for any claims arising from these Terms or the Service shall not exceed the greater of $0 USD or the amount you have paid to us in the past twelve months (which is currently $0 as the Service is free).</P>
      </Section>

      <Section title="Indemnification">
        <P>You agree to indemnify and hold harmless ParkQuest and its creator from any claims, losses, damages, liabilities, and expenses (including reasonable legal fees) arising from your use of the Service, your User Content, or your violation of these Terms.</P>
      </Section>

      <Section title="Termination">
        <P>You may stop using ParkQuest and delete your account at any time through the account settings.</P>
        <P>We may suspend or terminate your access to the Service at any time, with or without cause, and with or without notice. Upon termination, your right to use the Service ceases immediately. Provisions of these Terms that by their nature should survive termination will do so, including Sections 4, 6, 8, 9, and 10.</P>
      </Section>

      <Section title="Changes to these terms">
        <P>We may update these Terms from time to time. When we do, we will update the effective date at the top of this page. If changes are material, we will provide notice within the app. Continued use of ParkQuest after updated Terms take effect constitutes your acceptance of the new Terms.</P>
      </Section>

      <Section title="Governing law">
        <P>These Terms are governed by the laws of the State of New York, without regard to its conflict-of-law principles. Any disputes arising from these Terms or the Service shall be resolved in the courts located in New York.</P>
      </Section>

      <Section title="Contact">
        <P>
          Questions about these Terms? Reach us through the{" "}
          <Link href="/support" style={{ color: "var(--primary)", fontWeight: 600, textDecoration: "none" }}>
            support page
          </Link>
          .
        </P>
      </Section>
    </>
  );
}
