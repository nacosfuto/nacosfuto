import React from 'react';
import Navbar from '../components/Nav/Navbar';
import Footer from '../components/Footer';
import ScrollToTopLink from '../components/ScrollToTopLink';

const SECTIONS = [
  {
    title: '1. Acceptance of Terms',
    body: (
      <p>
        By accessing or using the NACOS FUTO website, Student Portal, Upskill Hub, Electra e-voting
        portal, or related services, you agree to comply with these Terms of Service and applicable
        Federal University of Technology, Owerri (FUTO) student regulations.
      </p>
    ),
  },
  {
    title: '2. Accounts & Acceptable Use',
    body: (
      <ul className="list-disc pl-5 space-y-2">
        <li>You must provide accurate institutional information (registration number and name) during account activation and election accreditation.</li>
        <li>You are responsible for safeguarding your password, OTP codes, and session access.</li>
        <li>You may not attempt to bypass authentication, access another student&apos;s records, disrupt services, scrape private data, or submit fraudulent payment or voting requests.</li>
      </ul>
    ),
  },
  {
    title: '3. Departmental Dues, ID Cards & Receipts',
    body: (
      <p>
        Fees displayed on the Student Portal reflect the active rates configured by the department for
        the current academic session. Payments are processed through Bachs.io. Digital ID cards and
        clearance receipts are issued once payment settlement is authoritatively confirmed. Misuse or
        falsification of digital ID cards or receipts is subject to departmental disciplinary action.
      </p>
    ),
  },
  {
    title: '4. Academic Resources & Self-Service Results',
    body: (
      <p>
        Materials published in the Academic Resource Hub and Upskill Hub are provided for educational
        purposes. Self-service GPA and result entries recorded by students in the Student Portal are
        for personal tracking and do not replace official FUTO Senate-approved academic transcripts.
      </p>
    ),
  },
  {
    title: '5. Electra E-Voting Integrity',
    body: (
      <p>
        Electra enforces one-person, one-vote accreditation per active election session under the
        supervision of the Independent Student Electoral Commission (ISEC). Any attempt to impersonate
        another voter, manipulate ballots, or tamper with election services will be disqualified and
        reported to the appropriate authorities.
      </p>
    ),
  },
  {
    title: '6. Service Availability & Updates',
    body: (
      <p>
        We strive to keep all NACOS FUTO digital services reliable and secure, though scheduled
        maintenance or third-party outages may occasionally cause brief interruptions. These terms
        may be updated periodically; continued use after updates indicates acceptance. Questions can
        be directed to{' '}
        <a href="mailto:hello@nacosfuto.com.ng" className="text-[#138601] dark:text-[#4bd043] font-semibold hover:underline">
          hello@nacosfuto.com.ng
        </a>
        .
      </p>
    ),
  },
];

const TermsOfService = () => {
  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-white">
      <Navbar />
      <main className="flex-1 pt-28 pb-20">
        <div className="site-container max-w-4xl">
          <div className="mb-10">
            <p className="text-xs font-bold uppercase tracking-widest text-[#138601] dark:text-[#4bd043] mb-2">
              Legal &amp; Governance
            </p>
            <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight mb-3">
              Terms of Service
            </h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Last updated: December 2026 &middot; Governing use of the NACOS FUTO digital ecosystem.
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
            <ScrollToTopLink to="/privacy-policy" className="text-[#138601] dark:text-[#4bd043] font-semibold hover:underline">
              &larr; Read Privacy Policy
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

export default TermsOfService;
