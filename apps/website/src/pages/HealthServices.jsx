import React, { useState } from 'react';
import {
  HeartPulse,
  Stethoscope,
  Pill,
  Microscope,
  Eye,
  Ambulance,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import Navbar from '../components/Nav/Navbar';
import Footer from '../components/Footer';

const categories = [
  'Academic Complaint',
  'Facility / Lab Issue',
  'Harassment / Victimization',
  'Security Concern',
  'Health / Medical Emergency',
  'Lost and Found',
  'Other',
];

const clinicalUnits = [
  {
    title: 'General Outpatient Care',
    icon: Stethoscope,
    desc: 'Primary clinical consultations, routine diagnosis, and general medical support for students and staff.',
  },
  {
    title: 'Emergency Response',
    icon: Ambulance,
    desc: 'Initial stabilization and urgent medical attention for acute campus injuries and medical emergencies.',
  },
  {
    title: 'Pharmaceutical Services',
    icon: Pill,
    desc: 'Dispensing of essential prescribed medications and support for eligible student health coverage.',
  },
  {
    title: 'Diagnostic Laboratory',
    icon: Microscope,
    desc: 'Routine medical laboratory tests and diagnostic screenings to support clinical evaluation.',
  },
  {
    title: 'Guidance & Counseling',
    icon: HeartPulse,
    desc: 'Confidential student counseling and wellness support for academic stress and personal wellbeing.',
  },
  {
    title: 'Vision & Dental Support',
    icon: Eye,
    desc: 'Basic eye and dental checkups, referrals, and preventive care guidance.',
  },
];

const HealthServices = () => {
  const [formData, setFormData] = useState({
    category: 'Health / Medical Emergency',
    subject: '',
    message: '',
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const phoneNumber = '2349069675276';
    const text = `*New Issue Reported*\n\n*Category:* ${formData.category}\n*Subject:* ${formData.subject}\n*Message:* ${formData.message}`;
    const encodedText = encodeURIComponent(text);
    window.open(`https://wa.me/${phoneNumber}?text=${encodedText}`, '_blank');
  };

  const handleEmergency = () => {
    const phoneNumber = '2349069675276';
    const text = `*🚨 EMERGENCY ALERT 🚨*\n\nAn emergency has been reported through the NACOS Website portal. Immediate attention required!`;
    const encodedText = encodeURIComponent(text);
    window.open(`https://wa.me/${phoneNumber}?text=${encodedText}`, '_blank');
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#041801] text-gray-900 dark:text-gray-100 flex flex-col font-sans transition-colors duration-300">
      <Navbar />

      {/* ─── Hero Section ─── */}
      <section className="relative bg-gradient-to-br from-[#083002] via-[#0b3d03] to-[#041801] text-white pt-24 pb-16 overflow-hidden">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#13860115_1px,transparent_1px),linear-gradient(to_bottom,#13860115_1px,transparent_1px)] bg-[size:3rem_3rem] pointer-events-none" />

        <div className="site-container relative z-10">
          <div className="max-w-3xl">
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white mb-4 leading-tight">
              FUTO Medical Centre & <br />
              <span className="text-[#4bd043]">Student Health Services</span>
            </h1>

            <p className="text-base sm:text-lg text-green-100/80 leading-relaxed mb-8">
              Supporting student healthcare, medical clearance guidance, and health emergency reporting at the Federal University of Technology, Owerri.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <a
                href="#book-consultation"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-lg hover:shadow-red-600/30 transition-all cursor-pointer"
              >
                <AlertCircle className="w-4 h-4" />
                <span>Report Health Emergency</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Clinical Services Grid ─── */}
      <section className="py-16 site-container">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mb-2">
            Campus Health Services
          </h2>
          <p className="text-sm text-gray-600 dark:text-green-100/70">
            Overview of medical and student wellness support available through the university health centre.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {clinicalUnits.map((unit, idx) => {
            const Icon = unit.icon;
            return (
              <div
                key={idx}
                className="p-6 rounded-2xl bg-white dark:bg-[#083002] border border-gray-200 dark:border-[#138601]/30 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-green-50 dark:bg-[#0d4603] text-[#138601] dark:text-[#4bd043] flex items-center justify-center">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                    {unit.title}
                  </h3>
                  <p className="text-xs text-gray-600 dark:text-green-100/75 leading-relaxed">
                    {unit.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── Student Registration & TSHIP Information ─── */}
      <section className="py-12 bg-emerald-50/60 dark:bg-[#062402] border-y border-emerald-100 dark:border-[#138601]/25">
        <div className="site-container max-w-3xl">
          <div className="space-y-4">
            <h3 className="text-2xl font-black text-gray-900 dark:text-white">
              Tertiary Institution Social Health Insurance Programme (TSHIP)
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 dark:text-green-100/75 leading-relaxed">
              Registered students of FUTO can complete their clinic registration at the university health centre to access medical consultations and eligible care under TSHIP.
            </p>

            <div className="space-y-2.5 text-xs text-gray-700 dark:text-green-100/80 pt-2">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#138601] dark:text-[#4bd043] shrink-0 mt-0.5" />
                <span>Visit the university health centre medical records desk with your required student registration documents.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#138601] dark:text-[#4bd043] shrink-0 mt-0.5" />
                <span>Complete the required medical screening and obtain your university medical clearance for registration.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Health Emergency Form (Matches Report an Issue) ─── */}
      <section id="book-consultation" className="py-16 site-container">
        <div className="max-w-2xl mx-auto bg-white dark:bg-[#083002] rounded-[var(--radius-feature)] border border-gray-200 dark:border-[#138601]/30 p-7 sm:p-10 shadow-[var(--shadow-sm)]">
          <div className="text-center mb-8">
            <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white mb-4">
              Health / Medical Emergency
            </h2>
            <p className="text-sm opacity-80 max-w-lg mx-auto">
              We value your safety and student wellbeing. Please submit your health emergency or concern directly to the secretariat.
              <br />
              <span className="text-xs opacity-75">
                (This will open an encrypted WhatsApp direct line)
              </span>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-2 opacity-90">
                Category
              </label>
              <select
                name="category"
                value={formData.category}
                onChange={handleInputChange}
                className="w-full h-11 px-4 rounded-[var(--radius-button)] border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#041801] text-gray-900 dark:text-white text-sm shadow-[var(--shadow-xs)] focus:border-[#138601] focus-visible:ring-2 focus-visible:ring-[#138601]/30 outline-none transition-all"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-2 opacity-90">
                Subject
              </label>
              <input
                type="text"
                name="subject"
                value={formData.subject}
                onChange={handleInputChange}
                placeholder="Brief summary of the health emergency or issue..."
                className="w-full h-11 px-4 rounded-[var(--radius-button)] border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#041801] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-green-100/40 text-sm shadow-[var(--shadow-xs)] focus:border-[#138601] focus-visible:ring-2 focus-visible:ring-[#138601]/30 outline-none transition-all"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider mb-2 opacity-90">
                Message Content
              </label>
              <textarea
                name="message"
                value={formData.message}
                onChange={handleInputChange}
                rows={4}
                placeholder="Describe the health emergency or issue in detail..."
                className="w-full min-h-[110px] px-4 py-3 rounded-[var(--radius-button)] border border-gray-300 dark:border-[#138601]/30 bg-white dark:bg-[#041801] text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-green-100/40 text-sm shadow-[var(--shadow-xs)] focus:border-[#138601] focus-visible:ring-2 focus-visible:ring-[#138601]/30 outline-none transition-all"
                required
              />
            </div>

            <button
              type="submit"
              className="btn-primary w-full min-h-[44px] px-6 py-2.5 bg-[#138601] hover:bg-[#0f6c01] text-white font-medium tracking-[-0.005em] text-sm rounded-[var(--radius-button)] shadow-[var(--shadow-xs)] transition-all duration-300 active:scale-[0.99] cursor-pointer"
            >
              Submit Report via WhatsApp
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-[#138601]/20 text-center">
            <p className="mb-3 text-red-500 font-semibold text-xs uppercase tracking-wider">
              Is this a life-threatening emergency?
            </p>
            <button
              type="button"
              onClick={handleEmergency}
              className="min-h-[44px] bg-red-600 hover:bg-red-700 text-white font-medium py-2.5 px-7 rounded-[var(--radius-button)] transition-all duration-300 active:scale-[0.99] shadow-[var(--shadow-xs)] text-xs tracking-wider cursor-pointer"
            >
              REPORT AN EMERGENCY
            </button>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
};

export default HealthServices;
