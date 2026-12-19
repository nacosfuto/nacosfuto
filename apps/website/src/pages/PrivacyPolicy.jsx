import React from 'react';
import Navbar from '../components/Nav/Navbar';
import Footer from '../components/Footer';
import ScrollToTopLink from '../components/ScrollToTopLink';

const SECTIONS = [
  {
    title: '1. Who We Are',
    body: (
      <p>
        The Nigeria Association of Computing Students (NACOS), Federal University of Technology,
        Owerri (FUTO) Chapter, operates the NACOS FUTO digital ecosystem—including the public
        website, Student Portal, Upskill Hub, and Electra e-voting platform. This Privacy Policy
        explains how we collect, use, store, and protect personal data in line with the{' '}
        <strong>Nigeria Data Protection Act (NDPA) 2023</strong>.
      </p>
    ),
  },
  {
    title: '2. Data We Collect',
    body: (
      <ul className="list-disc pl-5 space-y-2">
        <li><strong>Identity & Academic Records:</strong> Full name, registration/matriculation number, department, level, admission year, and student profile photo for ID cards.</li>
        <li><strong>Contact Information:</strong> Email address and phone number used for account activation, OTP verification, receipts, and official notices.</li>
        <li><strong>Payment Metadata:</strong> Transaction references, payment type (e.g., departmental dues or ID card fee), academic session, amount, and confirmation status. Card or bank credentials are handled exclusively by our payment provider (Bachs.io) and are never stored by NACOS FUTO.</li>
        <li><strong>Self-Service Academic Data:</strong> Courses, scores, and GPA entries saved by students in the Student Portal.</li>
        <li><strong>Electoral Accreditation Data:</strong> Verification records bound to an election session; temporary accreditation emails are not overwritten onto permanent student profiles.</li>
      </ul>
    ),
  },
  {
    title: '3. How We Use Your Data',
    body: (
      <ul className="list-disc pl-5 space-y-2">
        <li>Verify student eligibility for portal access, digital ID cards, dues clearance, hackathons, and elections.</li>
        <li>Issue official digital receipts, payment confirmations, and one-time verification codes (OTPs).</li>
        <li>Deliver academic resources, Upskill Hub learning tracks, and departmental announcements.</li>
        <li>Maintain security audit logs, prevent fraud, and enforce role-based access controls.</li>
      </ul>
    ),
  },
  {
    title: '4. Third-Party Service Providers',
    body: (
      <p>
        We share only the minimum necessary data with trusted infrastructure providers operating
        under security controls: <strong>Supabase</strong> (PostgreSQL database & Row-Level Security),{' '}
        <strong>Bachs.io</strong> (payment processing), <strong>Resend</strong> (transactional email),{' '}
        <strong>Cloudinary</strong> (media CDN), and <strong>Backblaze B2</strong> (academic resource storage).
        We never sell student personal data.
      </p>
    ),
  },
  {
    title: '5. Security & Data Retention',
    body: (
      <p>
        Passwords are hashed with unique per-user salted PBKDF2, sensitive tables are protected by
        database-level Row-Level Security and server-side session checks, and all traffic is encrypted
        over HTTPS/TLS. Personal records are retained for the duration of a student&apos;s active
        academic relationship with the department and archived or purged thereafter according to
        departmental governance requirements.
      </p>
    ),
  },
  {
    title: '6. Your Rights Under NDPA 2023',
    body: (
      <p>
        You may request access to, correction of, export of, or deletion of personal data held about
        you (subject to statutory academic, financial receipt, and election-audit retention
        obligations). Authenticated students may submit requests via{' '}
        <code>POST /api/privacy/data-request</code> or by emailing our data-protection contact at{' '}
        <a href="mailto:hello@nacosfuto.com.ng" className="text-[#138601] dark:text-[#4bd043] font-semibold hover:underline">
          hello@nacosfuto.com.ng
        </a>
        .
      </p>
    ),
  },
  {
    title: '7. Support, Dispute Resolution & Response SLA',
    body: (
      <ul className="list-disc pl-5 space-y-2">
        <li><strong>Support &amp; Privacy Contact:</strong> Email <a href="mailto:hello@nacosfuto.com.ng" className="text-[#138601] dark:text-[#4bd043] font-semibold hover:underline">hello@nacosfuto.com.ng</a> or call +234 806 951 4271 (Department of Computer Science, FUTO).</li>
        <li><strong>Initial Acknowledgement:</strong> Within <strong>48 hours</strong> (business days).</li>
        <li><strong>Payment &amp; Digital ID Card Disputes:</strong> Investigated and resolved within <strong>5 business days</strong> upon submission of your transaction reference and registration number.</li>
        <li><strong>NDPA Data Subject Requests (Access / Export / Deletion):</strong> Completed within <strong>30 calendar days</strong> of identity verification.</li>
      </ul>
    ),
  },
];

const PrivacyPolicy = () => {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white">
      <Navbar />
      <main className="flex-1 pt-28 pb-20">
        <div className="site-container max-w-4xl">
          <div className="mb-10">
            <p className="text-xs font-bold uppercase tracking-widest text-[#138601] dark:text-[#4bd043] mb-2">
              Legal &amp; Data Protection
            </p>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight mb-3">
              Privacy Policy
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Last updated: December 2026 &middot; Aligned with the Nigeria Data Protection Act (NDPA) 2023.
            </p>
          </div>

          <div className="space-y-6">
            {SECTIONS.map((section) => (
              <section
                key={section.title}
                className="rounded-2xl bg-white dark:bg-[#083002]/70 border border-gray-200 dark:border-[#138601]/30 p-6 md:p-8 shadow-sm"
              >
                <h2 className="text-lg md:text-xl font-bold mb-3 text-gray-900 dark:text-white">
                  {section.title}
                </h2>
                <div className="text-sm md:text-[15px] leading-relaxed text-gray-700 dark:text-gray-200">
                  {section.body}
                </div>
              </section>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-gray-200 dark:border-white/10 pt-6 text-sm">
            <ScrollToTopLink to="/terms-of-service" className="text-[#138601] dark:text-[#4bd043] font-semibold hover:underline">
              Read Terms of Service &rarr;
            </ScrollToTopLink>
            <ScrollToTopLink to="/contact" className="text-gray-600 dark:text-gray-300 hover:underline">
              Contact Department
            </ScrollToTopLink>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default PrivacyPolicy;
