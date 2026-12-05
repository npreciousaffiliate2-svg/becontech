-- Isolated Sandbox Demo Tenant (college_id = 'demo') for live OneCampusOS sales & onboarding walkthroughs.
-- Strictly scoped to college_id = 'demo' — NEVER touches any real school data.
-- Assigned a Private / Lifetime ₦0 plan so it never bills or inflates HQ revenue.

-- 1. Private Lifetime Sandbox Plan (hidden from public website & other schools)
INSERT INTO public.saas_plans (
  id, code, name, description, price_kobo, billing_cycle, max_students, max_staff,
  custom_domain_allowed, is_custom_pricing, is_private, sort_order, features, is_active
)
VALUES (
  'plan-sandbox-demo',
  'SANDBOX_DEMO',
  'Internal Sandbox Demo',
  'Internal OneCampusOS walkthrough environment (₦0, hidden from public website).',
  0,
  'LIFETIME',
  5000,
  500,
  true,
  false,
  true,
  99,
  '["Internal walkthrough sandbox","Isolated demo dataset","All modules enabled"]'::jsonb,
  true
)
ON CONFLICT (id) DO NOTHING;

-- 2. Demo College Tenant Row
INSERT INTO public.colleges (id, name, short_name, domain, active_session, active_semester)
VALUES (
  'demo',
  'OneCampusOS Demo College',
  'DEMO',
  'demo.onecampusos.useoneid.com',
  '2026/2027 Academic Session',
  'First Semester'
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  short_name = EXCLUDED.short_name,
  domain = EXCLUDED.domain,
  updated_at = NOW();

-- 3. Demo Tenant Settings
INSERT INTO public.tenant_settings (
  id, college_id, institution_name, institution_acronym, institution_code,
  campus_address, official_email, official_phone, website_url, accreditation_reg_no,
  active_session, active_semester, institution_type, institutional_sector,
  subdomain, primary_color, sidebar_color, is_active, admissions_open,
  application_fee_kobo, acceptance_fee_kobo, minimum_cutoff_score,
  academic_levels, academic_semesters, academic_sessions, max_students,
  portal_banner_text, portal_hero_title, portal_hero_subtitle
)
VALUES (
  'tenant-demo',
  'demo',
  'OneCampusOS Demo College',
  'DEMO',
  'DEMO-001',
  '14 Innovation Avenue, Victoria Island, Lagos, Nigeria',
  'demo@onecampusos.com',
  '+234 800 000 1000',
  'https://demo.onecampusos.useoneid.com',
  'DEMO/ACCRED/2026/001',
  '2026/2027 Academic Session',
  'First Semester',
  'HEALTH_COLLEGE',
  'College of Health Technology',
  'demo',
  '#0F7640',
  '#093322',
  true,
  true,
  1000000,
  2500000,
  50,
  ARRAY['100 Level','200 Level','300 Level','400 Level'],
  ARRAY['First Semester','Second Semester'],
  ARRAY['2025/2026','2026/2027','2027/2028'],
  5000,
  'Sandbox Demo Environment — Explore admissions, fees, academics, multi-campus, and inventory live.',
  'Welcome to OneCampusOS Demo College Portal',
  'Live interactive walkthrough portal demonstrating admissions, fee collection, student records, multi-campus branches, and inventory management.'
)
ON CONFLICT (id) DO UPDATE SET
  institution_name = EXCLUDED.institution_name,
  subdomain = 'demo',
  is_active = true,
  updated_at = NOW();

-- 4. Demo Subscription (₦0 Lifetime Private)
INSERT INTO public.school_subscriptions (
  id, college_id, plan_id, status, billing_cycle, amount_kobo,
  current_period_start, current_period_end, notes
)
VALUES (
  'sub-demo-sandbox',
  'demo',
  'plan-sandbox-demo',
  'ACTIVE',
  'LIFETIME',
  0,
  NOW(),
  NOW() + INTERVAL '10 years',
  'Internal OneCampusOS Sandbox Demo Portal (excluded from revenue)'
)
ON CONFLICT (college_id) DO UPDATE SET
  plan_id = 'plan-sandbox-demo',
  status = 'ACTIVE',
  billing_cycle = 'LIFETIME',
  amount_kobo = 0,
  updated_at = NOW();

-- 5. Clean any previous demo operational records before re-seeding (strictly college_id = 'demo')
DELETE FROM public.operational_records WHERE college_id = 'demo';
DELETE FROM public.students WHERE college_id = 'demo';
DELETE FROM public.student_ledgers WHERE college_id = 'demo';
DELETE FROM public.official_receipts WHERE college_id = 'demo';

-- 6. Seed 2 Campuses (enables live Multi-Campus Switcher in Topbar!)
INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
('demo:registry.campuses:campus-demo-main', 'demo', 'registry.campuses', '{"id":"campus-demo-main","code":"MAIN","name":"Main Campus (Lagos)","address":"14 Innovation Avenue, Victoria Island","city":"Lagos","phone":"+234 800 000 1001","coordinator":"Dr. Chidi Okonkwo","isMain":true}'::jsonb, NOW()),
('demo:registry.campuses:campus-demo-annex', 'demo', 'registry.campuses', '{"id":"campus-demo-annex","code":"ANX","name":"Ikeja Annex Campus","address":"28 Oba Akran Avenue, Ikeja","city":"Lagos","phone":"+234 800 000 1002","coordinator":"Mrs. Amina Garba","isMain":false}'::jsonb, NOW());

-- 7. Seed 3 Departments
INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
('demo:registry.departments:dept-demo-che', 'demo', 'registry.departments', '{"id":"dept-demo-che","name":"Community Health Department","code":"CHE","hod":"Dr. Chidi Okonkwo","hodTitle":"Head of Department","hodEmail":"chidi.okonkwo@demo.onecampusos.com","hodPhone":"+234 800 000 1011","office":"Block A, Room 101","approvedQuota":200,"programmesCount":2,"studentsCount":3,"facultyCount":2,"accreditationStatus":"FULL","accreditationValidUntil":"October 2029","regulatoryBody":"CHPRBN","regulatoryBodyFull":"Community Health Practitioners Registration Board","programmes":[{"name":"Community Health Extension Worker (CHEW)","duration":"3-Year Diploma","students":2},{"name":"Junior Community Health Worker (JCHEW)","duration":"2-Year Certificate","students":1}],"courses":[]}'::jsonb, NOW()),
('demo:registry.departments:dept-demo-mls', 'demo', 'registry.departments', '{"id":"dept-demo-mls","name":"Medical Laboratory Science","code":"MLS","hod":"Mrs. Amina Garba","hodTitle":"Head of Department","hodEmail":"amina.garba@demo.onecampusos.com","hodPhone":"+234 800 000 1012","office":"Science Complex, Room 204","approvedQuota":150,"programmesCount":1,"studentsCount":2,"facultyCount":1,"accreditationStatus":"FULL","accreditationValidUntil":"September 2029","regulatoryBody":"MLSCN","regulatoryBodyFull":"Medical Laboratory Science Council","programmes":[{"name":"Medical Laboratory Technician (MLT)","duration":"3-Year Diploma","students":2}],"courses":[]}'::jsonb, NOW()),
('demo:registry.departments:dept-demo-him', 'demo', 'registry.departments', '{"id":"dept-demo-him","name":"Health Information Management","code":"HIM","hod":"Mr. Tunde Balogun","hodTitle":"Head of Department","hodEmail":"tunde.balogun@demo.onecampusos.com","hodPhone":"+234 800 000 1013","office":"ICT Wing, Room 105","approvedQuota":120,"programmesCount":1,"studentsCount":1,"facultyCount":1,"accreditationStatus":"FULL","accreditationValidUntil":"November 2029","regulatoryBody":"HRORBN","regulatoryBodyFull":"Health Records Officers Registration Board","programmes":[{"name":"National Diploma in Health Information (ND HIM)","duration":"2-Year National Diploma","students":1}],"courses":[]}'::jsonb, NOW());

-- 8. Seed 4 Courses
INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
('demo:registry.courses:CHE 101', 'demo', 'registry.courses', '{"code":"CHE 101","title":"Introduction to Primary Healthcare","department":"Community Health Department","departmentCode":"CHE","level":"100 Level","semester":"First Semester","creditUnits":3,"lectureHours":2,"practicalHours":1,"lecturer":"Dr. Chidi Okonkwo"}'::jsonb, NOW()),
('demo:registry.courses:CHE 201', 'demo', 'registry.courses', '{"code":"CHE 201","title":"Maternal & Child Health Clinics","department":"Community Health Department","departmentCode":"CHE","level":"200 Level","semester":"First Semester","creditUnits":4,"lectureHours":2,"practicalHours":2,"lecturer":"Dr. Chidi Okonkwo"}'::jsonb, NOW()),
('demo:registry.courses:MLS 101', 'demo', 'registry.courses', '{"code":"MLS 101","title":"Clinical Hematology & Lab Safety","department":"Medical Laboratory Science","departmentCode":"MLS","level":"100 Level","semester":"First Semester","creditUnits":3,"lectureHours":2,"practicalHours":1,"lecturer":"Mrs. Amina Garba"}'::jsonb, NOW()),
('demo:registry.courses:HIM 101', 'demo', 'registry.courses', '{"code":"HIM 101","title":"Medical Terminology & Health Records","department":"Health Information Management","departmentCode":"HIM","level":"100 Level","semester":"First Semester","creditUnits":3,"lectureHours":2,"practicalHours":1,"lecturer":"Mr. Tunde Balogun"}'::jsonb, NOW());

-- 9. Seed 4 Staff Members (across both campuses)
INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
('demo:staff.members:stf-demo-01', 'demo', 'staff.members', '{"id":"stf-demo-01","campusId":"campus-demo-main","staffId":"DEMO/ACAD/0001","fullName":"Dr. Chidi Okonkwo","credentials":"MBBS, MPH","designation":"Senior Lecturer & HOD","departmentCode":"CHE","departmentName":"Community Health Department","employmentType":"FULL_TIME","employmentStatus":"ACTIVE","email":"chidi.okonkwo@demo.onecampusos.com","phone":"+234 800 000 1011","basicSalaryKobo":32000000,"hazardAllowanceKobo":4000000,"teachingAllowanceKobo":3500000,"payeTaxKobo":2800000,"pensionKobo":2560000}'::jsonb, NOW()),
('demo:staff.members:stf-demo-02', 'demo', 'staff.members', '{"id":"stf-demo-02","campusId":"campus-demo-annex","staffId":"DEMO/ACAD/0002","fullName":"Mrs. Amina Garba","credentials":"BMLS, MSc","designation":"Chief Lab Scientist & HOD","departmentCode":"MLS","departmentName":"Medical Laboratory Science","employmentType":"FULL_TIME","employmentStatus":"ACTIVE","email":"amina.garba@demo.onecampusos.com","phone":"+234 800 000 1012","basicSalaryKobo":29000000,"hazardAllowanceKobo":3500000,"teachingAllowanceKobo":3000000,"payeTaxKobo":2400000,"pensionKobo":2320000}'::jsonb, NOW()),
('demo:staff.members:stf-demo-03', 'demo', 'staff.members', '{"id":"stf-demo-03","campusId":"campus-demo-main","staffId":"DEMO/ACAD/0003","fullName":"Mr. Tunde Balogun","credentials":"HND, BSc HIM","designation":"Lecturer I & HOD","departmentCode":"HIM","departmentName":"Health Information Management","employmentType":"FULL_TIME","employmentStatus":"ACTIVE","email":"tunde.balogun@demo.onecampusos.com","phone":"+234 800 000 1013","basicSalaryKobo":24000000,"hazardAllowanceKobo":2000000,"teachingAllowanceKobo":2500000,"payeTaxKobo":1900000,"pensionKobo":1920000}'::jsonb, NOW()),
('demo:staff.members:stf-demo-04', 'demo', 'staff.members', '{"id":"stf-demo-04","campusId":"campus-demo-annex","staffId":"DEMO/ADM/0004","fullName":"Mrs. Grace Eze","credentials":"BSc Accounting, ACA","designation":"School Bursar","departmentCode":"GENERAL","departmentName":"Bursary & Accounts","employmentType":"ADMINISTRATIVE","employmentStatus":"ACTIVE","email":"grace.eze@demo.onecampusos.com","phone":"+234 800 000 1014","basicSalaryKobo":28000000,"hazardAllowanceKobo":1500000,"teachingAllowanceKobo":0,"payeTaxKobo":2100000,"pensionKobo":2240000}'::jsonb, NOW());

-- 10. Seed 6 Enrolled Students (students table + sis.students operational_records)
INSERT INTO public.students (id, college_id, matric_number, full_name, email, phone, department_code, programme, level, cgpa, fees_status, clinical_clearance, attendance_percentage, status, details) VALUES
('stu-demo-01', 'demo', 'DEMO/CHE/2026/001', 'Zainab Abdullahi', 'zainab.abdullahi@demo.onecampusos.com', '+234 803 111 2001', 'CHE', 'Community Health Extension Worker (CHEW)', '200 Level', 4.42, 'PAID', 'CLEARED', 92, 'ACTIVE', '{"campusId":"campus-demo-main","gender":"Female","stateOfOrigin":"Kano","lga":"Nassarawa","bloodGroup":"O+","genotype":"AA","hepatitisB":"Vaccinated"}'::jsonb),
('stu-demo-02', 'demo', 'DEMO/CHE/2026/002', 'Samuel Okafor', 'samuel.okafor@demo.onecampusos.com', '+234 803 111 2002', 'CHE', 'Community Health Extension Worker (CHEW)', '100 Level', 3.95, 'PAID', 'CLEARED', 88, 'ACTIVE', '{"campusId":"campus-demo-main","gender":"Male","stateOfOrigin":"Anambra","lga":"Awka South","bloodGroup":"A+","genotype":"AA","hepatitisB":"Vaccinated"}'::jsonb),
('stu-demo-03', 'demo', 'DEMO/MLS/2026/003', 'Esther Adewale', 'esther.adewale@demo.onecampusos.com', '+234 803 111 2003', 'MLS', 'Medical Laboratory Technician (MLT)', '200 Level', 4.65, 'PAID', 'CLEARED', 95, 'ACTIVE', '{"campusId":"campus-demo-annex","gender":"Female","stateOfOrigin":"Oyo","lga":"Ibadan North","bloodGroup":"B+","genotype":"AA","hepatitisB":"Vaccinated"}'::jsonb),
('stu-demo-04', 'demo', 'DEMO/MLS/2026/004', 'Ibrahim Musa', 'ibrahim.musa@demo.onecampusos.com', '+234 803 111 2004', 'MLS', 'Medical Laboratory Technician (MLT)', '100 Level', 3.60, 'PARTIAL', 'PENDING', 81, 'ACTIVE', '{"campusId":"campus-demo-annex","gender":"Male","stateOfOrigin":"Kaduna","lga":"Zaria","bloodGroup":"O+","genotype":"AS","hepatitisB":"Not Known / Pending Test"}'::jsonb),
('stu-demo-05', 'demo', 'DEMO/HIM/2026/005', 'Chidinma Nwosu', 'chidinma.nwosu@demo.onecampusos.com', '+234 803 111 2005', 'HIM', 'National Diploma in Health Information (ND HIM)', '100 Level', 4.18, 'PAID', 'CLEARED', 90, 'ACTIVE', '{"campusId":"campus-demo-main","gender":"Female","stateOfOrigin":"Imo","lga":"Owerri Municipal","bloodGroup":"A+","genotype":"AA","hepatitisB":"Vaccinated"}'::jsonb),
('stu-demo-06', 'demo', 'DEMO/CHE/2026/006', 'David Akpan', 'david.akpan@demo.onecampusos.com', '+234 803 111 2006', 'CHE', 'Junior Community Health Worker (JCHEW)', '100 Level', 3.45, 'OWING', 'PENDING', 78, 'ACTIVE', '{"campusId":"campus-demo-annex","gender":"Male","stateOfOrigin":"Akwa Ibom","lga":"Uyo","bloodGroup":"Not Known / Pending Test","genotype":"Not Known / Pending Test","hepatitisB":"Not Known / Pending Test"}'::jsonb);

INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at)
SELECT
  'demo:sis.students:' || id,
  'demo',
  'sis.students',
  jsonb_build_object(
    'id', id,
    'matricNumber', matric_number,
    'fullName', full_name,
    'email', email,
    'phone', phone,
    'departmentCode', department_code,
    'department', CASE department_code WHEN 'CHE' THEN 'Community Health Department' WHEN 'MLS' THEN 'Medical Laboratory Science' ELSE 'Health Information Management' END,
    'programme', programme,
    'level', level,
    'cgpa', cgpa,
    'feesStatus', fees_status,
    'clinicalClearance', clinical_clearance,
    'attendancePct', attendance_percentage,
    'status', status
  ) || COALESCE(details, '{}'::jsonb),
  NOW()
FROM public.students
WHERE college_id = 'demo';

-- 11. Seed 4 Admission Candidates
INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
('demo:admissions.candidates:cand-demo-01', 'demo', 'admissions.candidates', '{"id":"cand-demo-01","applicationNumber":"DEMO/APP/2026/001","fullName":"Aisha Bello","email":"aisha.bello@demo.onecampusos.com","phone":"+234 805 200 0001","gender":"Female","stateOfOrigin":"Lagos","lga":"Ikeja","country":"Nigeria","programme":"Community Health Extension Worker (CHEW)","programmeCode":"CHE","department":"Community Health Department","regulatoryBody":"CHPRBN","olevelExamType":"WAEC (SSCE)","olevelExamYear":"2025","olevelStatus":"VERIFIED","olevelSubjects":[{"subject":"English","grade":"B3"},{"subject":"Mathematics","grade":"C4"},{"subject":"Biology","grade":"B2"},{"subject":"Chemistry","grade":"C5"},{"subject":"Physics","grade":"C4"}],"cbtScore":78,"cbtDate":"2026-10-15","status":"ADMITTED","applicationFeePaid":true,"acceptanceFeePaid":true}'::jsonb, NOW()),
('demo:admissions.candidates:cand-demo-02', 'demo', 'admissions.candidates', '{"id":"cand-demo-02","applicationNumber":"DEMO/APP/2026/002","fullName":"Daniel Ogunleye","email":"daniel.ogunleye@demo.onecampusos.com","phone":"+234 805 200 0002","gender":"Male","stateOfOrigin":"Ogun","lga":"Abeokuta South","country":"Nigeria","programme":"Medical Laboratory Technician (MLT)","programmeCode":"MLS","department":"Medical Laboratory Science","regulatoryBody":"MLSCN","olevelExamType":"NECO","olevelExamYear":"2025","olevelStatus":"VERIFIED","olevelSubjects":[{"subject":"English","grade":"C4"},{"subject":"Mathematics","grade":"B3"},{"subject":"Biology","grade":"B3"},{"subject":"Chemistry","grade":"B2"},{"subject":"Physics","grade":"C5"}],"cbtScore":71,"cbtDate":"2026-10-16","status":"SCREENED","applicationFeePaid":true,"acceptanceFeePaid":false}'::jsonb, NOW()),
('demo:admissions.candidates:cand-demo-03', 'demo', 'admissions.candidates', '{"id":"cand-demo-03","applicationNumber":"DEMO/APP/2026/003","fullName":"Mercy Danjuma","email":"mercy.danjuma@demo.onecampusos.com","phone":"+234 805 200 0003","gender":"Female","stateOfOrigin":"Plateau","lga":"Jos North","country":"Nigeria","programme":"National Diploma in Health Information (ND HIM)","programmeCode":"HIM","department":"Health Information Management","regulatoryBody":"HRORBN","olevelExamType":"WAEC (SSCE)","olevelExamYear":"2025","olevelStatus":"PENDING","olevelSubjects":[{"subject":"English","grade":"B2"},{"subject":"Mathematics","grade":"C4"},{"subject":"Biology","grade":"C4"},{"subject":"Chemistry","grade":"C6"},{"subject":"Physics","grade":"C5"}],"cbtScore":0,"cbtDate":"Pending","status":"APPLIED","applicationFeePaid":true,"acceptanceFeePaid":false}'::jsonb, NOW());

-- 12. Seed Bursary Ledgers & Official Receipts
INSERT INTO public.student_ledgers (id, college_id, student_id, matric_number, entry_type, category, description, amount_kobo, balance_after_kobo, reference_id, created_at) VALUES
('ldg-demo-01', 'demo', 'stu-demo-01', 'DEMO/CHE/2026/001', 'credit', 'TUITION', 'First Semester Tuition Fee Payment', 18500000, 0, 'DEMO-PAY-0001', NOW() - INTERVAL '12 days'),
('ldg-demo-02', 'demo', 'stu-demo-02', 'DEMO/CHE/2026/002', 'credit', 'TUITION', 'First Semester Tuition Fee Payment', 18500000, 0, 'DEMO-PAY-0002', NOW() - INTERVAL '9 days'),
('ldg-demo-03', 'demo', 'stu-demo-03', 'DEMO/MLS/2026/003', 'credit', 'TUITION', 'First Semester Tuition & Lab Fee', 21000000, 0, 'DEMO-PAY-0003', NOW() - INTERVAL '5 days'),
('ldg-demo-04', 'demo', 'stu-demo-04', 'DEMO/MLS/2026/004', 'credit', 'TUITION', 'First Installment Tuition Payment', 10500000, 10500000, 'DEMO-PAY-0004', NOW() - INTERVAL '2 days');

INSERT INTO public.official_receipts (receipt_number, college_id, student_id, student_name, matric_number, programme, level, category, amount_kobo, payment_method, transaction_reference, gateway_reference, qr_verification_hash, issuer, paid_at) VALUES
('DEMO-RCT-2026-0001', 'demo', 'stu-demo-01', 'Zainab Abdullahi', 'DEMO/CHE/2026/001', 'Community Health Extension Worker (CHEW)', '200 Level', 'TUITION', 18500000, 'PAYSTACK', 'DEMO-PAY-0001', 'PSK-DEMO-0001', 'VERIFIED-DEMO-0001', 'Bursary Office', NOW() - INTERVAL '12 days'),
('DEMO-RCT-2026-0002', 'demo', 'stu-demo-02', 'Samuel Okafor', 'DEMO/CHE/2026/002', 'Community Health Extension Worker (CHEW)', '100 Level', 'TUITION', 18500000, 'PAYSTACK', 'DEMO-PAY-0002', 'PSK-DEMO-0002', 'VERIFIED-DEMO-0002', 'Bursary Office', NOW() - INTERVAL '9 days'),
('DEMO-RCT-2026-0003', 'demo', 'stu-demo-03', 'Esther Adewale', 'DEMO/MLS/2026/003', 'Medical Laboratory Technician (MLT)', '200 Level', 'TUITION', 21000000, 'BANK_TRANSFER', 'DEMO-PAY-0003', 'BNK-DEMO-0003', 'VERIFIED-DEMO-0003', 'Bursary Office', NOW() - INTERVAL '5 days'),
('DEMO-RCT-2026-0004', 'demo', 'stu-demo-04', 'Ibrahim Musa', 'DEMO/MLS/2026/004', 'Medical Laboratory Technician (MLT)', '100 Level', 'TUITION', 10500000, 'PAYSTACK', 'DEMO-PAY-0004', 'PSK-DEMO-0004', 'VERIFIED-DEMO-0004', 'Bursary Office', NOW() - INTERVAL '2 days');

-- 13. Seed Hostel Halls & Rooms
INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
('demo:hostels.halls:hall-demo-f', 'demo', 'hostels.halls', '{"id":"hall-demo-f","code":"UFH","name":"Unity Female Hall","gender":"FEMALE"}'::jsonb, NOW()),
('demo:hostels.halls:hall-demo-m', 'demo', 'hostels.halls', '{"id":"hall-demo-m","code":"EMH","name":"Emerald Male Hall","gender":"MALE"}'::jsonb, NOW()),
('demo:hostels.rooms:rm-demo-01', 'demo', 'hostels.rooms', '{"id":"rm-demo-01","roomCode":"UFH-101","blockCode":"UFH","blockName":"Unity Female Hall","gender":"FEMALE","floor":"Ground Floor","roomType":"QUAD_4BED","capacity":4,"occupied":1,"status":"AVAILABLE","amenities":["Solar Power","Ensuite Bath","Study Desk"],"occupants":[{"bedSlot":"Bed A","studentName":"Zainab Abdullahi","matricNo":"DEMO/CHE/2026/001","programme":"Community Health Extension Worker (CHEW)","level":"200 Level","phone":"+234 803 111 2001"}]}'::jsonb, NOW()),
('demo:hostels.rooms:rm-demo-02', 'demo', 'hostels.rooms', '{"id":"rm-demo-02","roomCode":"EMH-101","blockCode":"EMH","blockName":"Emerald Male Hall","gender":"MALE","floor":"Ground Floor","roomType":"DOUBLE_2BED","capacity":2,"occupied":1,"status":"AVAILABLE","amenities":["Solar Power","Wardrobe","Study Desk"],"occupants":[{"bedSlot":"Bed A","studentName":"Samuel Okafor","matricNo":"DEMO/CHE/2026/002","programme":"Community Health Extension Worker (CHEW)","level":"100 Level","phone":"+234 803 111 2002"}]}'::jsonb, NOW());

-- 14. Seed Inventory Items & Movements
INSERT INTO public.operational_records (id, college_id, record_kind, payload, updated_at) VALUES
('demo:inventory.items:inv-demo-01', 'demo', 'inventory.items', '{"id":"inv-demo-01","sku":"INV-0001","name":"Binocular Compound Microscope","category":"MEDICAL_EQUIPMENT","unit":"Units","quantity":14,"reorderLevel":5,"unitCostKobo":28500000,"location":"Pathology Lab 1","campusId":"campus-demo-main","campusName":"Main Campus (Lagos)","supplier":"MedEquip Nigeria Ltd","condition":"GOOD","updatedAt":"2026-12-01T09:00:00Z"}'::jsonb, NOW()),
('demo:inventory.items:inv-demo-02', 'demo', 'inventory.items', '{"id":"inv-demo-02","sku":"INV-0002","name":"Disposable Latex Gloves (Box of 100)","category":"LAB_CONSUMABLES","unit":"Boxes","quantity":8,"reorderLevel":15,"unitCostKobo":850000,"location":"Central Medical Store","campusId":"campus-demo-main","campusName":"Main Campus (Lagos)","supplier":"HealthCare Supply Co.","condition":"GOOD","updatedAt":"2026-12-02T10:30:00Z"}'::jsonb, NOW()),
('demo:inventory.items:inv-demo-03', 'demo', 'inventory.items', '{"id":"inv-demo-03","sku":"INV-0003","name":"Exam Answer Booklets (Pack of 100)","category":"STATIONERY_OFFICE","unit":"Packs","quantity":42,"reorderLevel":10,"unitCostKobo":1200000,"location":"Exams & Records Store","campusId":"campus-demo-annex","campusName":"Ikeja Annex Campus","supplier":"EduPrint Press","condition":"GOOD","updatedAt":"2026-12-03T11:15:00Z"}'::jsonb, NOW()),
('demo:inventory.movements:mv-demo-01', 'demo', 'inventory.movements', '{"id":"mv-demo-01","itemId":"inv-demo-02","sku":"INV-0002","itemName":"Disposable Latex Gloves (Box of 100)","type":"STOCK_OUT","quantity":6,"balanceAfter":8,"departmentName":"Medical Laboratory Science","recipientOrSupplier":"Mrs. Amina Garba","reference":"MV-2026-0001","notes":"Weekly hematology lab practicals","recordedBy":"Store Officer","createdAt":"2026-12-02T10:30:00Z"}'::jsonb, NOW());
