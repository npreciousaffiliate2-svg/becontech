import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, FileCheck, LockKeyhole } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

export const AUTH_SECURITY_LINE =
  'Official institutional portal. Your account and personal records are kept safe and private.';

export const AuthFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { schoolProfile, institutionProfile, activeCollegeId } = useApp();
  const isBethsaida = activeCollegeId === 'bethsaida';
  const primaryColor = schoolProfile?.primaryColor || '#0F7640';
  const sidebarColor = schoolProfile?.sidebarColor || '#093322';
  const logoSrc = schoolProfile?.logoUrl || (isBethsaida ? '/BeonTech-Logo.png' : '/school-logo-placeholder.png');
  const acronym = (schoolProfile?.institutionAcronym || activeCollegeId || 'SCH').slice(0, 6).toUpperCase();
  const instName = schoolProfile?.institutionName?.replace(' Ltd', '') || 'Official School Portal';

  const copyByType = {
    HEALTH_COLLEGE: {
      headline: 'Welcome to Your Official College Portal.',
      subtitle:
        'Everything you need for admissions, course registration, school fee payments, exam results, and hospital clinical postings in one easy-to-use place.',
      b1Title: 'Admissions & Course Registration',
      b1Desc: 'Apply for admission online, register your semester courses, and download lecture notes with ease.',
      b2Title: 'Results, Practice Tests & Clinical Postings',
      b2Desc: 'View your semester grades, take practice tests for your board exams, and check your hospital posting schedule.',
      b3Title: 'School Fees & Instant Receipts',
      b3Desc: 'Pay your tuition and hostel fees online and print your official college receipt right away.',
    },
    POLYTECHNIC: {
      headline: `Welcome to ${acronym} Digital Portal.`,
      subtitle:
        'Manage ND/HND admissions, semester course registration, tuition payments, SIWES placements, and academic transcripts in one unified portal.',
      b1Title: 'Admissions & ND/HND Registration',
      b1Desc: 'Submit applications, register semester courses, and access department lecture materials anytime.',
      b2Title: 'Results, CBT & SIWES Logbooks',
      b2Desc: 'Track your 4.00 CGPA broadsheet results, take CBT assessments, and manage SIWES industrial training clearance.',
      b3Title: 'Tuition Payments & Verified Receipts',
      b3Desc: 'Pay school and hostel fees online with instant verifiable digital receipts.',
    },
    UNIVERSITY: {
      headline: `Welcome to ${acronym} Academic Portal.`,
      subtitle:
        'Your official gateway for undergraduate admissions, course registration, 5.00 CGPA transcripts, e-learning, and bursary payments.',
      b1Title: 'Admissions & Course Registration',
      b1Desc: 'Register semester courses, download courseware, and view lecture timetables from any device.',
      b2Title: 'Grades, Transcripts & CBT',
      b2Desc: 'Access approved semester results, track your cumulative GPA, and take online assessments.',
      b3Title: 'Bursary Ledger & Instant Receipts',
      b3Desc: 'Pay tuition, acceptance, and accommodation fees securely and print official receipts immediately.',
    },
    SECONDARY_SCHOOL: {
      headline: `Welcome to ${instName} Portal.`,
      subtitle:
        'Connecting students, parents, and teachers for admissions, termly report cards, daily attendance, e-learning, and school fee payments.',
      b1Title: 'Admissions & Student Records',
      b1Desc: 'Apply online, check entrance assessment status, and access class timetables and study notes.',
      b2Title: 'Termly Report Cards & CBT Practice',
      b2Desc: 'View First, Second, and Third Term performance reports, attendance records, and practice tests.',
      b3Title: 'School Fees & Parent Receipts',
      b3Desc: 'Pay termly school fees securely online and download verified bursary receipts anytime.',
    },
  }[institutionProfile.type];

  return (
    <div className="min-h-screen w-full flex bg-white font-sans">
      <div
        style={{
          background:
            sidebarColor !== '#093322'
              ? `linear-gradient(180deg, ${sidebarColor} 0%, #050a14 100%)`
              : 'linear-gradient(180deg, #093322 0%, #052015 100%)',
        }}
        className="hidden lg:flex w-1/2 relative items-center justify-center p-12 overflow-hidden select-none"
      >
        <div className="max-w-md flex flex-col justify-between h-full relative z-10 py-8">
          <Link to="/" className="flex items-center gap-3 hover:opacity-90 transition-opacity">
            {logoSrc ? (
              <img
                src={logoSrc}
                alt="School crest"
                className="w-10 h-10 rounded-[4px] bg-white object-contain p-1 shadow-md shrink-0"
              />
            ) : (
              <div
                className="w-10 h-10 rounded-[4px] bg-white flex items-center justify-center text-xs font-extrabold shadow-md shrink-0"
                style={{ color: primaryColor }}
              >
                {acronym.slice(0, 4)}
              </div>
            )}
            <div>
              <span className="text-xl font-extrabold tracking-wider text-white uppercase block leading-none font-sans">
                {acronym}
              </span>
              <span className="text-[11px] text-white/80 block mt-1 font-sans">
                {instName}
              </span>
            </div>
          </Link>

          <div className="flex flex-col gap-6 my-auto">
            <div className="flex flex-col gap-2.5">
              <h2 className="text-3xl font-extrabold tracking-tight text-white leading-tight">
                {copyByType.headline}
              </h2>
              <p className="text-sm text-white/80 leading-relaxed font-normal">
                {copyByType.subtitle}
              </p>
            </div>

            <div className="flex flex-col gap-4 text-xs">
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-[4px] bg-white/10 border border-white/20 flex items-center justify-center text-white shrink-0">
                  <ShieldCheck className="w-4 h-4 text-[#13A348]" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-bold text-white">{copyByType.b1Title}</span>
                  <span className="text-white/75 leading-relaxed">
                    {copyByType.b1Desc}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-[4px] bg-white/10 border border-white/20 flex items-center justify-center text-white shrink-0">
                  <FileCheck className="w-4 h-4 text-[#FEC10A]" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-bold text-white">{copyByType.b2Title}</span>
                  <span className="text-white/75 leading-relaxed">
                    {copyByType.b2Desc}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-[4px] bg-white/10 border border-white/20 flex items-center justify-center text-white shrink-0">
                  <LockKeyhole className="w-4 h-4 text-emerald-300" />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-bold text-white">{copyByType.b3Title}</span>
                  <span className="text-white/75 leading-relaxed">
                    {copyByType.b3Desc}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-white/70">
            <span>{schoolProfile?.officialPhone || (isBethsaida ? '+234 907 578 9045' : schoolProfile?.officialEmail || instName)}</span>
            <span className="text-white font-medium">
              Academic Session:{' '}
              {(schoolProfile?.activeSession || '2026/2027')
                .replace(/\s*Academic Session\s*/i, '')
                .trim()}
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center px-6 sm:px-12 lg:px-16 py-12 max-w-xl mx-auto w-full">
        {schoolProfile?.maintenanceMode && (
          <div className="mb-5 p-3.5 bg-amber-50 border border-amber-300 rounded-[4px] text-xs text-amber-950 space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-extrabold uppercase tracking-wider text-amber-900">
                {schoolProfile.maintenanceTitle || 'Scheduled System Maintenance'}
              </span>
              <span className="px-2 py-0.5 bg-amber-200 text-amber-950 rounded-[3px] font-bold text-[10px]">
                ETA: {schoolProfile.maintenanceEta || 'Within 2 hours'}
              </span>
            </div>
            <p className="text-amber-800 leading-relaxed">
              {schoolProfile.maintenanceMessage ||
                'The college portal is currently undergoing scheduled maintenance. Administrator sign-in remains active.'}
            </p>
          </div>
        )}
        <div className="w-full">{children}</div>
      </div>
    </div>
  );
};
